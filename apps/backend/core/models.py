from django.db import models


class Item(models.Model):
    class Condition(models.TextChoices):
        NEW = "new", "New"
        GOOD = "good", "Good"
        FAIR = "fair", "Fair"
        POOR = "poor", "Poor"

    name = models.CharField(max_length=255, blank=True)
    brand = models.CharField(max_length=255, blank=True)
    color = models.CharField(max_length=255, blank=True)
    size = models.CharField(max_length=255, blank=True)
    category = models.CharField(max_length=255, blank=True)
    condition = models.CharField(max_length=16, choices=Condition.choices, blank=True)
    notes = models.TextField(blank=True)
    storage_location = models.CharField(max_length=255, blank=True)
    photo = models.ImageField(upload_to="items/")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.name or "Untitled item"
