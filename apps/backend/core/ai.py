import base64
import json
from typing import Any
from urllib import error, request

from django.conf import settings

from .models import Item


class ItemSuggestionError(Exception):
    """Raised when the AI suggestion request fails."""


class ItemSuggestionUnavailableError(ItemSuggestionError):
    """Raised when the AI suggestion feature is not configured."""


def normalize_text_value(value: Any) -> str:
    if not isinstance(value, str):
        return ""

    return value.strip()[:255]


def normalize_condition_value(value: Any) -> str:
    if not isinstance(value, str):
        return ""

    normalized = value.strip().lower()
    condition_map = {
        "": "",
        "new": Item.Condition.NEW,
        "like new": Item.Condition.NEW,
        "excellent": Item.Condition.GOOD,
        "very good": Item.Condition.GOOD,
        "good": Item.Condition.GOOD,
        "used": Item.Condition.FAIR,
        "fair": Item.Condition.FAIR,
        "okay": Item.Condition.FAIR,
        "ok": Item.Condition.FAIR,
        "poor": Item.Condition.POOR,
        "bad": Item.Condition.POOR,
        "damaged": Item.Condition.POOR,
    }
    return condition_map.get(normalized, "")


def extract_json_object(raw_content: str) -> dict[str, Any]:
    stripped_content = raw_content.strip()

    if stripped_content.startswith("{") and stripped_content.endswith("}"):
        return json.loads(stripped_content)

    object_start = stripped_content.find("{")
    object_end = stripped_content.rfind("}")
    if object_start == -1 or object_end == -1 or object_start >= object_end:
        raise ItemSuggestionError("The AI response did not contain a JSON object.")

    return json.loads(stripped_content[object_start : object_end + 1])


def extract_message_content(payload: dict[str, Any]) -> str:
    try:
        content = payload["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise ItemSuggestionError("The AI response payload was missing the message content.") from exc

    if isinstance(content, str):
        return content

    if isinstance(content, list):
        text_parts = [
            part.get("text", "")
            for part in content
            if isinstance(part, dict) and part.get("type") == "text"
        ]
        if text_parts:
            return "\n".join(text_parts)

    raise ItemSuggestionError("The AI response message format was not supported.")


def build_suggestion_payload(photo) -> dict[str, Any]:
    photo_bytes = photo.read()
    photo.seek(0)
    encoded_photo = base64.b64encode(photo_bytes).decode("utf-8")
    photo_mime_type = getattr(photo, "content_type", None) or "image/jpeg"

    return {
        "model": settings.ITEM_SUGGESTIONS_AI_MODEL,
        "response_format": {"type": "json_object"},
        "temperature": 0.2,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You extract structured inventory details from one item photo. "
                    "Respond with one JSON object only. "
                    'Use the keys "brand", "color", "category", "condition", and "size". '
                    'Use empty strings for unknown values. '
                    'Condition must be one of "", "new", "good", "fair", or "poor". '
                    "Category should be a short reusable label."
                ),
            },
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": (
                            "Analyze this item photo and suggest inventory metadata for the visible item."
                        ),
                    },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:{photo_mime_type};base64,{encoded_photo}",
                        },
                    },
                ],
            },
        ],
    }


def suggest_item_details(photo) -> dict[str, str]:
    if not settings.ITEM_SUGGESTIONS_AI_ENABLED:
        raise ItemSuggestionUnavailableError(
            "AI suggestions are not configured on the backend. Set "
            "ITEM_SUGGESTIONS_AI_API_KEY and ITEM_SUGGESTIONS_AI_MODEL to enable them."
        )

    request_body = json.dumps(build_suggestion_payload(photo)).encode("utf-8")
    suggestion_request = request.Request(
        url=f"{settings.ITEM_SUGGESTIONS_AI_BASE_URL.rstrip('/')}/chat/completions",
        data=request_body,
        headers={
            "Authorization": f"Bearer {settings.ITEM_SUGGESTIONS_AI_API_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        with request.urlopen(
            suggestion_request,
            timeout=settings.ITEM_SUGGESTIONS_AI_TIMEOUT_SECONDS,
        ) as response:
            response_payload = json.loads(response.read().decode("utf-8"))
    except error.HTTPError as exc:
        error_payload = exc.read().decode("utf-8", errors="replace")
        raise ItemSuggestionError(
            f"The AI provider rejected the suggestion request ({exc.code}): {error_payload}"
        ) from exc
    except error.URLError as exc:
        raise ItemSuggestionError("The AI provider could not be reached.") from exc
    except json.JSONDecodeError as exc:
        raise ItemSuggestionError("The AI provider returned invalid JSON.") from exc

    try:
        suggestion_data = extract_json_object(extract_message_content(response_payload))
    except json.JSONDecodeError as exc:
        raise ItemSuggestionError("The AI response was not valid JSON.") from exc

    return {
        "brand": normalize_text_value(suggestion_data.get("brand")),
        "color": normalize_text_value(suggestion_data.get("color")),
        "category": normalize_text_value(suggestion_data.get("category")),
        "condition": normalize_condition_value(suggestion_data.get("condition")),
        "size": normalize_text_value(suggestion_data.get("size")),
    }
