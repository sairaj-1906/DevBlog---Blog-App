from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from rest_framework import generics, permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from blogs.models import Post
from comments.models import Comment
from likes.models import Like

from .serializers import RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        serializer = UserSerializer(
            request.user,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data)


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"detail": "A refresh token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            RefreshToken(refresh_token).blacklist()
        except TokenError:
            return Response(
                {"detail": "The refresh token is invalid or expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_205_RESET_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def author_dashboard(request):
    if request.user.role != request.user.Role.AUTHOR and not request.user.is_staff:
        raise PermissionDenied("An author account is required.")
    posts = Post.objects.filter(author=request.user)
    stats = posts.aggregate(
        total=Count("id"),
        published=Count("id", filter=Q(status=Post.Status.PUBLISHED)),
        drafts=Count("id", filter=Q(status=Post.Status.DRAFT)),
    )
    return Response({
        **stats,
        "comments": Comment.objects.filter(post__author=request.user).count(),
        "likes": Like.objects.filter(post__author=request.user).count(),
    })


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_dashboard(request):
    User = get_user_model()
    return Response({
        "users": User.objects.count(),
        "authors": User.objects.filter(role=User.Role.AUTHOR).count(),
        "posts": Post.objects.count(),
        "published": Post.objects.filter(status=Post.Status.PUBLISHED).count(),
        "drafts": Post.objects.filter(status=Post.Status.DRAFT).count(),
        "comments": Comment.objects.count(),
        "likes": Like.objects.count(),
    })

