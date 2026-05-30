from django.db.models.functions import Lower
from rest_framework import generics, parsers
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Item
from .serializers import ItemSerializer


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


class CategoryListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        categories = list(
            Item.objects.exclude(category="")
            .annotate(category_lower=Lower("category"))
            .order_by("category_lower", "category")
            .values_list("category", flat=True)
            .distinct()
        )
        return Response(categories)


class StorageLocationListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        storage_locations = list(
            Item.objects.exclude(storage_location="")
            .annotate(storage_location_lower=Lower("storage_location"))
            .order_by("storage_location_lower", "storage_location")
            .values_list("storage_location", flat=True)
            .distinct()
        )
        return Response(storage_locations)
