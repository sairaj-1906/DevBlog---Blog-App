from django.utils import timezone
from rest_framework import serializers

from .models import Post
from categories.models import Category, Tag


class PostSerializer(serializers.ModelSerializer):
    author_username = serializers.CharField(
        source="author.username",
        read_only=True,
    )

    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
    )
    likes_count = serializers.IntegerField(read_only=True)
    liked_by_user = serializers.SerializerMethodField()

    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.filter(is_active=True),
    )

    tags = serializers.PrimaryKeyRelatedField(
        queryset=Tag.objects.all(),
        many=True,
        required=False,
    )
    tag_names = serializers.SerializerMethodField()

    class Meta:
        model = Post

        fields = [
            "id",
            "author",
            "author_username",
            "category",
            "category_name",
            "tags",
            "tag_names",
            "title",
            "slug",
            "excerpt",
            "content",
            "cover_image",
            "status",
            "published_at",
            "created_at",
            "updated_at",
            "likes_count",
            "liked_by_user",
            "tag_names",
        ]

        read_only_fields = [
            "id",
            "author",
            "author_username",
            "slug",
            "published_at",
            "created_at",
            "updated_at",
            "likes_count",
            "liked_by_user",
        ]

    def get_liked_by_user(self, obj):
        request = self.context.get("request")
        return bool(
            request
            and request.user.is_authenticated
            and obj.likes.filter(user=request.user).exists()
        )

    def get_tag_names(self, obj):
        return [tag.name for tag in obj.tags.all()]

    def create(self, validated_data):
        if validated_data.get("status") == Post.Status.PUBLISHED:
            validated_data["published_at"] = timezone.now()

        return super().create(validated_data)

    def update(self, instance, validated_data):
        new_status = validated_data.get(
            "status",
            instance.status,
        )

        if new_status == Post.Status.PUBLISHED:
            if instance.published_at is None:
                validated_data["published_at"] = timezone.now()

        elif new_status == Post.Status.DRAFT:
            validated_data["published_at"] = None

        return super().update(instance, validated_data)
