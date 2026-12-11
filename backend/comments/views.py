from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticatedOrReadOnly

from .models import Comment
from .serializers import CommentSerializer
from .permissions import IsCommentOwnerOrReadOnly


class CommentViewSet(viewsets.ModelViewSet):
    serializer_class = CommentSerializer
    permission_classes = [
        IsAuthenticatedOrReadOnly,
        IsCommentOwnerOrReadOnly,
    ]
    filterset_fields = ["post", "parent"]

    def get_queryset(self):
        return Comment.objects.filter(
            is_active=True,
            post__status="published",
        ).select_related("author", "post")

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def perform_update(self, serializer):
        serializer.save()
