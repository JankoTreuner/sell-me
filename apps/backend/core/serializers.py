from rest_framework import serializers

from .models import Item


class ItemSerializer(serializers.ModelSerializer):
    user_item_id = serializers.IntegerField(source="id", read_only=True)

    class Meta:
        model = Item
        fields = [
            "id",
            "user_item_id",
            "name",
            "brand",
            "color",
            "size",
            "category",
            "condition",
            "notes",
            "storage_location",
            "photo",
            "created_at",
        ]
        read_only_fields = ["id", "user_item_id", "created_at"]
