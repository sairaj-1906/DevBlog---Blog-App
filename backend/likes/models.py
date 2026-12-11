from django.conf import settings
from django.db import models


class Like(models.Model):

    post = models.ForeignKey(
        "blogs.Post",
        on_delete=models.CASCADE,
        related_name="likes",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="likes",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            models.UniqueConstraint(
                fields=["post", "user"],
                name="unique_user_post_like",
            )
        ]

        indexes = [
            models.Index(fields=["post", "created_at"]),
        ]

    def __str__(self):
        return f"{self.user} likes {self.post}"
