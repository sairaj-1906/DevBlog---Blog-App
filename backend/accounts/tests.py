from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from categories.models import Category

User = get_user_model()


class AuthenticationAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.password = "SafePass!2026_example"

    def test_register_creates_reader_and_rejects_bad_password_confirmation(self):
        response = self.client.post("/api/accounts/register/", {
            "username": "newreader", "email": "reader@example.com",
            "password": self.password, "password_confirm": self.password,
        }, format="json")
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username="newreader")
        self.assertTrue(user.check_password(self.password))
        self.assertEqual(user.role, User.Role.READER)
        self.assertNotIn("password", response.data)

        response = self.client.post("/api/accounts/register/", {
            "username": "anotherreader", "email": "another@example.com",
            "password": self.password, "password_confirm": "different",
        }, format="json")
        self.assertEqual(response.status_code, 400)

    def test_login_refresh_profile_and_logout_blacklists_refresh(self):
        user = User.objects.create_user(
            username="author", email="author@example.com", password=self.password,
            role=User.Role.AUTHOR,
        )
        response = self.client.post("/api/accounts/login/", {
            "username": "author", "password": self.password,
        }, format="json")
        self.assertEqual(response.status_code, 200)
        access, refresh = response.data["access"], response.data["refresh"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        profile = self.client.get("/api/accounts/profile/")
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.data["role"], User.Role.AUTHOR)
        self.assertEqual(self.client.patch("/api/accounts/profile/", {
            "bio": "A short bio", "role": User.Role.READER,
        }, format="json").data["role"], User.Role.AUTHOR)
        self.assertEqual(self.client.post("/api/accounts/logout/", {
            "refresh": refresh,
        }, format="json").status_code, 205)
        self.assertEqual(self.client.post("/api/accounts/token/refresh/", {
            "refresh": refresh,
        }, format="json").status_code, 401)

    def test_profile_requires_authentication(self):
        self.assertEqual(self.client.get("/api/accounts/profile/").status_code, 401)

    def test_only_authors_can_create_posts(self):
        category = Category.objects.create(name="Engineering")
        reader = User.objects.create_user(
            username="reader", email="reader2@example.com", password=self.password,
        )
        author = User.objects.create_user(
            username="writer", email="writer@example.com", password=self.password,
            role=User.Role.AUTHOR,
        )
        post_data = {
            "category": category.pk, "title": "A first post", "content": "Content",
        }
        self.client.force_authenticate(reader)
        self.assertEqual(self.client.post("/api/posts/", post_data, format="json").status_code, 403)
        self.client.force_authenticate(author)
        self.assertEqual(self.client.post("/api/posts/", post_data, format="json").status_code, 201)
