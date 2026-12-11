from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


class Comment(models.Model):

    post = models.ForeignKey(
        "blogs.Post",
        on_delete=models.CASCADE,
        related_name="comments",
    )

    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="comments",
    )

    parent = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        blank=True,
        null=True,
        related_name="replies",
    )

    content = models.TextField(
        max_length=2000,
    )

    is_active = models.BooleanField(
        default=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["post", "created_at"]),
            models.Index(fields=["author", "created_at"]),
        ]

    def clean(self):
        if self.parent and self.parent.post_id != self.post_id:
            raise ValidationError(
                "A reply must belong to the same post as its parent comment."
            )

        if self.parent_id == self.pk and self.pk is not None:
            raise ValidationError("A comment cannot be its own parent.")

    def __str__(self):
        return f"Comment by {self.author} on {self.post}"
