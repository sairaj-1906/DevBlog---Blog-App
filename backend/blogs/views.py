from django.db.models import Count, Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticatedOrReadOnly

from .models import Post
from .serializers import PostSerializer
from .permissions import IsAuthorOrReadOnly


class PostViewSet(viewsets.ModelViewSet):
    serializer_class = PostSerializer

    permission_classes = [
        IsAuthenticatedOrReadOnly,
        IsAuthorOrReadOnly,
    ]

    lookup_field = "slug"

    search_fields = [
        "title",
        "excerpt",
        "content",
        "author__username",
    ]

    ordering_fields = [
        "created_at",
        "published_at",
        "title",
    ]

    ordering = ["-published_at"]

    filterset_fields = [
        "category",
        "status",
        "tags",
        "author",
    ]

    def get_queryset(self):
        queryset = Post.objects.select_related("author", "category").prefetch_related(
            "tags"
        ).annotate(likes_count=Count("likes", distinct=True))

        if self.request.user.is_staff:
            return queryset

        if self.request.user.is_authenticated:
            return queryset.filter(
                Q(status=Post.Status.PUBLISHED) | Q(author=self.request.user)
            )

        return queryset.filter(status=Post.Status.PUBLISHED)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
