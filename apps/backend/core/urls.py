from django.urls import path

from .views import (
    CategoryListView,
    HealthCheckView,
    ItemListCreateView,
    StorageLocationListView,
)

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("items/", ItemListCreateView.as_view(), name="item-list-create"),
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("storage-locations/", StorageLocationListView.as_view(), name="storage-location-list"),
]
