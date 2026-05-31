from rest_framework import serializers

from .models import Item


class ItemSerializer(serializers.ModelSerializer):
    user_item_id = serializers.IntegerField(source="id", read_only=True)

    class Meta:
        model = Item
        fields = [
            "id",
            "user_item_id",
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


class ItemPriceEstimateRequestSerializer(serializers.Serializer):
    brand = serializers.CharField(max_length=255, allow_blank=True, required=False)
    color = serializers.CharField(max_length=255, allow_blank=True, required=False)
    size = serializers.CharField(max_length=255, allow_blank=True, required=False)
    category = serializers.CharField(max_length=255, allow_blank=True, required=False)
    condition = serializers.ChoiceField(
        choices=[choice for choice, _label in Item.Condition.choices],
        allow_blank=True,
        required=False,
    )
