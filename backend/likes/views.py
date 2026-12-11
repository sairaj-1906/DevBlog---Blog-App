from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from blogs.models import Post
from .models import Like


class ToggleLikeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, post_id):
        post = get_object_or_404(
            Post,
            id=post_id,
            status=Post.Status.PUBLISHED,
        )

        like, created = Like.objects.get_or_create(
            post=post,
            user=request.user,
        )

        if not created:
            like.delete()
            liked = False
        else:
            liked = True

        return Response(
            {
                "liked": liked,
                "likes_count": post.likes.count(),
            },
            status=status.HTTP_200_OK,
        )
