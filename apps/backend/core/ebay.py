import base64
import hashlib
import json
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any
from urllib import error, parse, request

from django.conf import settings
from django.core.cache import cache

from .models import Item


class EbayPriceEstimateError(Exception):
    """Raised when the eBay estimation request fails."""


class EbayPriceEstimateUnavailableError(EbayPriceEstimateError):
    """Raised when the eBay estimation feature is not configured."""


class EbayPriceEstimateInputError(EbayPriceEstimateError):
    """Raised when the incoming estimate request is incomplete."""


class EbayPriceEstimateRateLimitError(EbayPriceEstimateError):
    """Raised when eBay rejects the request because of rate limits."""


def normalize_estimate_text(value: Any) -> str:
    if not isinstance(value, str):
        return ""

    return value.strip()[:255]


def get_price_source_configuration() -> tuple[str, str, str]:
    if settings.EBAY_PRICE_ESTIMATION_SOURCE == "sold_items":
        return (
            "sold_items",
            "Recent eBay sold prices",
            "/buy/marketplace_insights/v1_beta/item_summary/search",
        )

    return (
        "active_listings",
        "Current eBay asking prices",
        "/buy/browse/v1/item_summary/search",
    )


def get_condition_filter_ids(condition: str) -> list[str]:
    condition_map = {
        Item.Condition.NEW: ["1000", "1500", "2000"],
        Item.Condition.GOOD: ["3000", "4000", "5000"],
        Item.Condition.FAIR: ["5000", "6000"],
        Item.Condition.POOR: ["6000", "7000"],
    }
    return condition_map.get(condition, [])


def build_query_attempts(item_details: dict[str, Any]) -> list[str]:
    brand = normalize_estimate_text(item_details.get("brand"))
    category = normalize_estimate_text(item_details.get("category"))
    size = normalize_estimate_text(item_details.get("size"))
    color = normalize_estimate_text(item_details.get("color"))

    if not brand and not category:
        raise EbayPriceEstimateInputError(
            "Add at least a brand or category before requesting a price estimate."
        )

    candidates = [
        [brand, category, size, color],
        [brand, category, size],
        [brand, category, color],
        [brand, category],
        [brand, size],
        [category, size, color],
        [category, size],
        [brand],
        [category],
    ]

    query_attempts: list[str] = []
    seen_queries: set[str] = set()
    for parts in candidates:
        query = ",".join(part for part in parts if part)
        if query and query not in seen_queries:
            seen_queries.add(query)
            query_attempts.append(query)

    return query_attempts


def format_query_for_display(query: str) -> str:
    return query.replace(",", ", ")


def build_filter_value(condition: str) -> tuple[str, bool]:
    filter_parts = ["buyingOptions:{FIXED_PRICE}"]
    condition_ids = get_condition_filter_ids(condition)

    if condition_ids:
        filter_parts.append(f"conditionIds:{{{'|'.join(condition_ids)}}}")

    return ",".join(filter_parts), bool(condition_ids)


def extract_error_message(raw_payload: str, fallback: str) -> str:
    try:
        payload = json.loads(raw_payload)
    except json.JSONDecodeError:
        return raw_payload.strip() or fallback

    if isinstance(payload, dict):
        message = payload.get("message")
        if isinstance(message, str) and message.strip():
            return message.strip()

        errors = payload.get("errors")
        if isinstance(errors, list):
            messages = [
                entry.get("message", "").strip()
                for entry in errors
                if isinstance(entry, dict) and isinstance(entry.get("message"), str)
            ]
            if messages:
                return " ".join(messages)

    return fallback


def get_access_token_cache_key() -> str:
    cache_material = "|".join(
        [
            settings.EBAY_API_BASE_URL,
            settings.EBAY_PRICE_ESTIMATION_CLIENT_ID,
            settings.EBAY_PRICE_ESTIMATION_SCOPE,
        ]
    )
    return "ebay-price-estimation-token:" + hashlib.sha256(
        cache_material.encode("utf-8")
    ).hexdigest()


def fetch_ebay_access_token() -> str:
    if not settings.EBAY_PRICE_ESTIMATION_ENABLED:
        raise EbayPriceEstimateUnavailableError(
            "eBay price estimation is not configured on the backend. Set "
            "EBAY_PRICE_ESTIMATION_CLIENT_ID and EBAY_PRICE_ESTIMATION_CLIENT_SECRET to enable it."
        )

    cache_key = get_access_token_cache_key()
    cached_token = cache.get(cache_key)
    if isinstance(cached_token, str) and cached_token:
        return cached_token

    credentials = (
        f"{settings.EBAY_PRICE_ESTIMATION_CLIENT_ID}:"
        f"{settings.EBAY_PRICE_ESTIMATION_CLIENT_SECRET}"
    )
    encoded_credentials = base64.b64encode(credentials.encode("utf-8")).decode("utf-8")
    request_body = parse.urlencode(
        {
            "grant_type": "client_credentials",
            "scope": settings.EBAY_PRICE_ESTIMATION_SCOPE,
        }
    ).encode("utf-8")
    oauth_request = request.Request(
        url=f"{settings.EBAY_API_BASE_URL.rstrip('/')}/identity/v1/oauth2/token",
        data=request_body,
        headers={
            "Authorization": f"Basic {encoded_credentials}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )

    try:
        with request.urlopen(
            oauth_request,
            timeout=settings.EBAY_PRICE_ESTIMATION_TIMEOUT_SECONDS,
        ) as response:
            response_payload = json.loads(response.read().decode("utf-8"))
    except error.HTTPError as exc:
        error_payload = exc.read().decode("utf-8", errors="replace")
        error_message = extract_error_message(
            error_payload,
            "The eBay OAuth request was rejected.",
        )
        raise EbayPriceEstimateUnavailableError(
            f"eBay authentication failed: {error_message}"
        ) from exc
    except error.URLError as exc:
        raise EbayPriceEstimateError("The eBay OAuth endpoint could not be reached.") from exc
    except json.JSONDecodeError as exc:
        raise EbayPriceEstimateError("The eBay OAuth endpoint returned invalid JSON.") from exc

    access_token = response_payload.get("access_token", "")
    expires_in = response_payload.get("expires_in", 0)

    if not isinstance(access_token, str) or not access_token:
        raise EbayPriceEstimateError("The eBay OAuth response did not include an access token.")

    try:
        expires_in_seconds = max(int(expires_in) - 60, 1)
    except (TypeError, ValueError):
        expires_in_seconds = 3600

    cache.set(cache_key, access_token, expires_in_seconds)
    return access_token


def fetch_search_payload(query: str, filter_value: str) -> dict[str, Any]:
    access_token = fetch_ebay_access_token()
    _, _, endpoint_path = get_price_source_configuration()

    query_parameters = {
        "q": query,
        "limit": str(settings.EBAY_PRICE_ESTIMATION_SAMPLE_SIZE),
    }
    if filter_value:
        query_parameters["filter"] = filter_value

    search_request = request.Request(
        url=(
            f"{settings.EBAY_API_BASE_URL.rstrip('/')}{endpoint_path}"
            f"?{parse.urlencode(query_parameters)}"
        ),
        headers={
            "Authorization": f"Bearer {access_token}",
            "X-EBAY-C-MARKETPLACE-ID": settings.EBAY_PRICE_ESTIMATION_MARKETPLACE,
        },
        method="GET",
    )

    try:
        with request.urlopen(
            search_request,
            timeout=settings.EBAY_PRICE_ESTIMATION_TIMEOUT_SECONDS,
        ) as response:
            return json.loads(response.read().decode("utf-8"))
    except error.HTTPError as exc:
        error_payload = exc.read().decode("utf-8", errors="replace")
        error_message = extract_error_message(
            error_payload,
            f"eBay rejected the price estimation request ({exc.code}).",
        )
        if exc.code == 429:
            raise EbayPriceEstimateRateLimitError(
                "eBay rate-limited the price estimation request. Try again shortly."
            ) from exc
        raise EbayPriceEstimateError(error_message) from exc
    except error.URLError as exc:
        raise EbayPriceEstimateError("The eBay search endpoint could not be reached.") from exc
    except json.JSONDecodeError as exc:
        raise EbayPriceEstimateError("The eBay search endpoint returned invalid JSON.") from exc


def extract_price_samples(search_payload: dict[str, Any]) -> tuple[list[Decimal], str]:
    raw_items = search_payload.get("itemSummaries")
    if not isinstance(raw_items, list):
        return [], ""

    price_samples: list[Decimal] = []
    currency = ""
    for raw_item in raw_items:
        if not isinstance(raw_item, dict):
            continue

        price = raw_item.get("price")
        if not isinstance(price, dict):
            continue

        raw_value = price.get("value")
        raw_currency = price.get("currency")

        try:
            decimal_value = Decimal(str(raw_value))
        except (InvalidOperation, TypeError, ValueError):
            continue

        if decimal_value < 0:
            continue

        if isinstance(raw_currency, str) and raw_currency and not currency:
            currency = raw_currency

        price_samples.append(decimal_value)

    return price_samples, currency


def quantize_money(value: Decimal) -> str:
    return format(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), "f")


def calculate_price_range(price_samples: list[Decimal]) -> tuple[str, str]:
    sorted_prices = sorted(price_samples)
    if len(sorted_prices) <= 2:
        return quantize_money(sorted_prices[0]), quantize_money(sorted_prices[-1])

    low_index = int((len(sorted_prices) - 1) * Decimal("0.10"))
    high_index = int((len(sorted_prices) - 1) * Decimal("0.90"))
    return (
        quantize_money(sorted_prices[low_index]),
        quantize_money(sorted_prices[high_index]),
    )


def estimate_item_price(item_details: dict[str, Any]) -> dict[str, Any]:
    query_attempts = build_query_attempts(item_details)
    condition = normalize_estimate_text(item_details.get("condition")).lower()
    filter_value, condition_filter_applied = build_filter_value(condition)
    price_source, price_source_label, _ = get_price_source_configuration()
    formatted_attempts = [format_query_for_display(query) for query in query_attempts]

    for query in query_attempts:
        search_payload = fetch_search_payload(query, filter_value)
        price_samples, currency = extract_price_samples(search_payload)
        if not price_samples:
            continue

        estimated_low, estimated_high = calculate_price_range(price_samples)
        detail = (
            f"Based on {len(price_samples)} "
            f"{'recent sold eBay listings' if price_source == 'sold_items' else 'current eBay listings'}. "
            f"{'Asking prices can differ from final sale prices.' if price_source == 'active_listings' else ''}"
        ).strip()

        return {
            "estimate_found": True,
            "query": format_query_for_display(query),
            "query_attempts": formatted_attempts,
            "price_source": price_source,
            "price_source_label": price_source_label,
            "currency": currency,
            "estimated_low": estimated_low,
            "estimated_high": estimated_high,
            "sample_size": len(price_samples),
            "condition_filter_applied": condition_filter_applied,
            "detail": detail,
        }

    return {
        "estimate_found": False,
        "query": "",
        "query_attempts": formatted_attempts,
        "price_source": price_source,
        "price_source_label": price_source_label,
        "currency": "",
        "estimated_low": "",
        "estimated_high": "",
        "sample_size": 0,
        "condition_filter_applied": condition_filter_applied,
        "detail": "No comparable eBay listings were found for the current item details.",
    }
