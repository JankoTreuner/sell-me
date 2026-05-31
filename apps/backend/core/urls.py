from django.urls import path

from .views import (
    BrandListView,
    CategoryListView,
    ColorListView,
    HealthCheckView,
    ItemDestroyView,
    ItemListCreateView,
    ItemPriceEstimateView,
    ItemSuggestionView,
    SizeListView,
    StorageLocationListView,
)

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("items/", ItemListCreateView.as_view(), name="item-list-create"),
    path("items/<int:pk>/", ItemDestroyView.as_view(), name="item-destroy"),
    path("items/estimate-price/", ItemPriceEstimateView.as_view(), name="item-price-estimate"),
    path("items/suggest/", ItemSuggestionView.as_view(), name="item-suggestion"),
    path("brands/", BrandListView.as_view(), name="brand-list"),
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("colors/", ColorListView.as_view(), name="color-list"),
    path("sizes/", SizeListView.as_view(), name="size-list"),
    path("storage-locations/", StorageLocationListView.as_view(), name="storage-location-list"),
]
