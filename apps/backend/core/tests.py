import io
import tempfile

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


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class ItemApiTests(TestCase):
    def test_category_list_returns_existing_non_empty_categories(self):
        Item.objects.create(
            name="Tent",
            category="Camping",
            photo=make_test_image("tent.jpg"),
        )
        Item.objects.create(
            name="Helmet",
            category="Sports",
            photo=make_test_image("helmet.jpg"),
        )
        Item.objects.create(
            name="Lantern",
            category="Camping",
            photo=make_test_image("lantern.jpg"),
        )
        Item.objects.create(
            name="Mystery box",
            category="",
            photo=make_test_image("box.jpg"),
        )

        response = self.client.get("/api/categories/")

        self.assertEqual(response.status_code, 200)
        self.assertJSONEqual(response.content, ["Camping", "Sports"])

    def test_storage_location_list_returns_existing_non_empty_values(self):
        Item.objects.create(
            name="Tent",
            storage_location="Garage shelf 2",
            photo=make_test_image("tent-storage.jpg"),
        )
        Item.objects.create(
            name="Helmet",
            storage_location="Basement locker",
            photo=make_test_image("helmet-storage.jpg"),
        )
        Item.objects.create(
            name="Lantern",
            storage_location="Garage shelf 2",
            photo=make_test_image("lantern-storage.jpg"),
        )
        Item.objects.create(
            name="Mystery box",
            storage_location="",
            photo=make_test_image("box-storage.jpg"),
        )

        response = self.client.get("/api/storage-locations/")

        self.assertEqual(response.status_code, 200)
        self.assertJSONEqual(response.content, ["Basement locker", "Garage shelf 2"])

    def test_item_list_returns_created_items(self):
        item = Item.objects.create(
            name="Tent",
            brand="MSR",
            color="Green",
            size="2-person",
            category="Camping",
            condition=Item.Condition.GOOD,
            notes="Two-person tent",
            storage_location="Garage shelf 2",
            photo=make_test_image(),
        )

        response = self.client.get("/api/items/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        payload = response.json()[0]
        self.assertEqual(payload["id"], item.id)
        self.assertEqual(payload["user_item_id"], item.id)
        self.assertEqual(payload["name"], "Tent")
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
                "name": "Skateboard",
                "brand": "Santa Cruz",
                "color": "Black",
                "size": "8.0",
                "category": "Sports",
                "condition": Item.Condition.FAIR,
                "notes": "Needs new wheels",
                "storage_location": "Basement locker",
                "photo": make_test_image("skateboard.jpg"),
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Item.objects.count(), 1)
        item = Item.objects.get()
        self.assertEqual(response.json()["user_item_id"], item.id)
        self.assertEqual(item.name, "Skateboard")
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
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Item.objects.count(), 1)
        item = Item.objects.get()
        self.assertEqual(response.json()["user_item_id"], item.id)
        self.assertEqual(item.name, "")
        self.assertEqual(item.brand, "")
        self.assertEqual(item.color, "")
        self.assertEqual(item.size, "")
        self.assertEqual(item.category, "")
        self.assertEqual(item.condition, "")
        self.assertEqual(item.notes, "")
        self.assertEqual(item.storage_location, "")
