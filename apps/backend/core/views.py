from django.db.models.functions import Lower
from rest_framework import generics, parsers
from rest_framework.response import Response
from rest_framework.views import APIView

from .ai import (
    ItemSuggestionError,
    ItemSuggestionUnavailableError,
    suggest_item_details,
)
from .ebay import (
    EbayPriceEstimateError,
    EbayPriceEstimateInputError,
    EbayPriceEstimateRateLimitError,
    EbayPriceEstimateUnavailableError,
    estimate_item_price,
)
from .models import Item
from .serializers import ItemPriceEstimateRequestSerializer, ItemSerializer


def get_distinct_item_values(field_name):
    field_name_lower = f"{field_name}_lower"

    return list(
        Item.objects.exclude(**{field_name: ""})
        .annotate(**{field_name_lower: Lower(field_name)})
        .order_by(field_name_lower, field_name)
        .values_list(field_name, flat=True)
        .distinct()
    )


class HealthCheckView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        return Response(
            {
                "status": "ok",
                "service": "sell-me-backend",
            }
        )


class ItemListCreateView(generics.ListCreateAPIView):
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]
    queryset = Item.objects.all()
    serializer_class = ItemSerializer


class ItemDestroyView(generics.DestroyAPIView):
    queryset = Item.objects.all()
    serializer_class = ItemSerializer


class ItemSuggestionView(APIView):
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]

    def post(self, request):
        photo = request.FILES.get("photo")
        if photo is None:
            return Response({"photo": ["This field is required."]}, status=400)

        try:
            suggestions = suggest_item_details(photo)
        except ItemSuggestionUnavailableError as exc:
            return Response({"detail": str(exc)}, status=503)
        except ItemSuggestionError as exc:
            return Response({"detail": str(exc)}, status=502)

        return Response(suggestions)


class ItemPriceEstimateView(APIView):
    def post(self, request):
        serializer = ItemPriceEstimateRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            estimate = estimate_item_price(serializer.validated_data)
        except EbayPriceEstimateUnavailableError as exc:
            return Response({"detail": str(exc)}, status=503)
        except EbayPriceEstimateInputError as exc:
            return Response({"detail": str(exc)}, status=400)
        except EbayPriceEstimateRateLimitError as exc:
            return Response({"detail": str(exc)}, status=503)
        except EbayPriceEstimateError as exc:
            return Response({"detail": str(exc)}, status=502)

        return Response(estimate)


class DistinctItemFieldListView(APIView):
    field_name = ""

    def get(self, request):
        return Response(get_distinct_item_values(self.field_name))


class CategoryListView(DistinctItemFieldListView):
    field_name = "category"


class BrandListView(DistinctItemFieldListView):
    field_name = "brand"


class ColorListView(DistinctItemFieldListView):
    field_name = "color"


class SizeListView(DistinctItemFieldListView):
    field_name = "size"


class StorageLocationListView(DistinctItemFieldListView):
    field_name = "storage_location"
