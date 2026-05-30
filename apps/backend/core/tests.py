import io
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.test import override_settings
from PIL import Image

from .models import Item


class HealthCheckViewTests(TestCase):
    def test_health_check_returns_ok_payload(self):
        response = self.client.get("/api/health/")

        self.assertEqual(response.status_code, 200)
        self.assertJSONEqual(
            response.content,
            {
                "status": "ok",
                "service": "sell-me-backend",
            },
        )


TEMP_MEDIA_ROOT = tempfile.mkdtemp()


def make_test_image(name: str = "item.jpg") -> SimpleUploadedFile:
    buffer = io.BytesIO()
    image = Image.new("RGB", (8, 8), color="navy")
    image.save(buffer, format="JPEG")
    buffer.seek(0)
    return SimpleUploadedFile(name, buffer.read(), content_type="image/jpeg")


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT, API_AUTH_TOKEN="test-api-token")
class ItemApiTests(TestCase):
    auth_headers = {"HTTP_AUTHORIZATION": "Bearer test-api-token"}

    def assert_distinct_value_list(self, field_name, values, url, expected_values):
        for index, value in enumerate(values):
            Item.objects.create(
                **{field_name: value},
                photo=make_test_image(f"{field_name}-{index}.jpg"),
            )

        response = self.client.get(url, **self.auth_headers)

        self.assertEqual(response.status_code, 200)
        self.assertJSONEqual(response.content, expected_values)

    def test_category_list_returns_existing_non_empty_categories(self):
        self.assert_distinct_value_list(
            "category",
            ["Camping", "Sports", "Camping", ""],
            "/api/categories/",
            ["Camping", "Sports"],
        )

    def test_brand_list_returns_existing_non_empty_brands(self):
        self.assert_distinct_value_list(
            "brand",
            ["MSR", "Patagonia", "MSR", ""],
            "/api/brands/",
            ["MSR", "Patagonia"],
        )

    def test_color_list_returns_existing_non_empty_colors(self):
        self.assert_distinct_value_list(
            "color",
            ["Black", "Green", "Black", ""],
            "/api/colors/",
            ["Black", "Green"],
        )

    def test_size_list_returns_existing_non_empty_sizes(self):
        self.assert_distinct_value_list(
            "size",
            ["2-person", "Large", "2-person", ""],
            "/api/sizes/",
            ["2-person", "Large"],
        )

    def test_storage_location_list_returns_existing_non_empty_values(self):
        self.assert_distinct_value_list(
            "storage_location",
            ["Garage shelf 2", "Basement locker", "Garage shelf 2", ""],
            "/api/storage-locations/",
            ["Basement locker", "Garage shelf 2"],
        )

    def test_item_list_returns_created_items(self):
        item = Item.objects.create(
            brand="MSR",
            color="Green",
            size="2-person",
            category="Camping",
            condition=Item.Condition.GOOD,
            notes="Two-person tent",
            storage_location="Garage shelf 2",
            photo=make_test_image(),
        )

        response = self.client.get("/api/items/", **self.auth_headers)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        payload = response.json()[0]
        self.assertEqual(payload["id"], item.id)
        self.assertEqual(payload["user_item_id"], item.id)
        self.assertEqual(payload["brand"], "MSR")
        self.assertEqual(payload["color"], "Green")
        self.assertEqual(payload["size"], "2-person")
        self.assertEqual(payload["category"], "Camping")
        self.assertEqual(payload["condition"], Item.Condition.GOOD)
        self.assertEqual(payload["storage_location"], "Garage shelf 2")
        self.assertTrue(payload["photo"].startswith("http://testserver/media/items/"))

    def test_item_create_accepts_multipart_payload(self):
        response = self.client.post(
            "/api/items/",
            data={
                "brand": "Santa Cruz",
                "color": "Black",
                "size": "8.0",
                "category": "Sports",
                "condition": Item.Condition.FAIR,
                "notes": "Needs new wheels",
                "storage_location": "Basement locker",
                "photo": make_test_image("skateboard.jpg"),
            },
            **self.auth_headers,
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Item.objects.count(), 1)
        item = Item.objects.get()
        self.assertEqual(response.json()["user_item_id"], item.id)
        self.assertEqual(item.brand, "Santa Cruz")
        self.assertEqual(item.color, "Black")
        self.assertEqual(item.size, "8.0")
        self.assertEqual(item.category, "Sports")
        self.assertEqual(item.condition, Item.Condition.FAIR)
        self.assertEqual(item.storage_location, "Basement locker")

    def test_item_create_accepts_photo_only_payload(self):
        response = self.client.post(
            "/api/items/",
            data={
                "photo": make_test_image("photo-only.jpg"),
            },
            **self.auth_headers,
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Item.objects.count(), 1)
        item = Item.objects.get()
        self.assertEqual(response.json()["user_item_id"], item.id)
        self.assertEqual(item.brand, "")
        self.assertEqual(item.color, "")
        self.assertEqual(item.size, "")
        self.assertEqual(item.category, "")
        self.assertEqual(item.condition, "")
        self.assertEqual(item.notes, "")
        self.assertEqual(item.storage_location, "")

    def test_item_delete_removes_existing_item(self):
        item = Item.objects.create(photo=make_test_image("delete-me.jpg"))

        response = self.client.delete(f"/api/items/{item.id}/", **self.auth_headers)

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Item.objects.filter(id=item.id).exists())

    @override_settings(ITEM_SUGGESTIONS_AI_ENABLED=False)
    def test_item_suggestion_returns_service_unavailable_when_ai_is_disabled(self):
        response = self.client.post(
            "/api/items/suggest/",
            data={"photo": make_test_image("suggest-unavailable.jpg")},
            **self.auth_headers,
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json()["detail"],
            "AI suggestions are not configured on the backend. Set "
            "ITEM_SUGGESTIONS_AI_API_KEY and ITEM_SUGGESTIONS_AI_MODEL to enable them.",
        )

    @override_settings(ITEM_SUGGESTIONS_AI_ENABLED=True)
    @patch(
        "core.views.suggest_item_details",
        return_value={
            "brand": "Patagonia",
            "color": "Blue",
            "category": "Jacket",
            "condition": Item.Condition.GOOD,
            "size": "M",
        },
    )
    def test_item_suggestion_returns_ai_suggestions(self, suggest_item_details_mock):
        response = self.client.post(
            "/api/items/suggest/",
            data={"photo": make_test_image("suggest-success.jpg")},
            **self.auth_headers,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "brand": "Patagonia",
                "color": "Blue",
                "category": "Jacket",
                "condition": Item.Condition.GOOD,
                "size": "M",
            },
        )
        self.assertTrue(suggest_item_details_mock.called)

    def test_item_list_rejects_missing_authentication(self):
        response = self.client.get("/api/items/")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["detail"], "Authentication credentials were not provided.")

    @override_settings(API_AUTH_TOKEN="")
    def test_item_list_returns_service_error_when_api_token_is_not_configured(self):
        response = self.client.get("/api/items/", **self.auth_headers)

        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.json()["detail"],
            "API authentication is not configured on the backend. Set DJANGO_API_TOKEN to enable authenticated access.",
        )
