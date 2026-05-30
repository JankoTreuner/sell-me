from django.db.models.functions import Lower
from rest_framework import generics, parsers
from rest_framework.response import Response
from rest_framework.views import APIView

from .ai import (
    ItemSuggestionError,
    ItemSuggestionUnavailableError,
    suggest_item_details,
)
from .models import Item
from .serializers import ItemSerializer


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
    authentication_classes = []
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]
    permission_classes = []
    queryset = Item.objects.all()
    serializer_class = ItemSerializer


class ItemDestroyView(generics.DestroyAPIView):
    authentication_classes = []
    permission_classes = []
    queryset = Item.objects.all()
    serializer_class = ItemSerializer


class ItemSuggestionView(APIView):
    authentication_classes = []
    parser_classes = [parsers.MultiPartParser, parsers.FormParser]
    permission_classes = []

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


class DistinctItemFieldListView(APIView):
    authentication_classes = []
    permission_classes = []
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
