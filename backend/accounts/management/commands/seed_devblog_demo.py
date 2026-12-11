from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.utils.crypto import get_random_string
from django.utils import timezone

from blogs.models import Post
from categories.models import Category, Tag
from comments.models import Comment
from likes.models import Like


class Command(BaseCommand):
    help = "Create sample DevBlog content and three local demo accounts."

    demo_users = (
        ("demo_reader", "demo_reader@example.test", "reader"),
        ("demo_author", "demo_author@example.test", "author"),
        ("demo_author2", "demo_author2@example.test", "author"),
    )

    categories = ("Engineering", "Career", "Tools")
    tags = ("python", "django", "workflow", "javascript", "accessibility")

    stories = (
        {
            "title": "A Calm Way to Start a New Codebase",
            "category": "Engineering",
            "tags": ("python", "workflow"),
            "excerpt": "A practical first-hour checklist for understanding a project before changing it.",
            "content": "<p>Starting in an unfamiliar codebase can feel like opening a book halfway through. Resist the urge to change something immediately. First, build a small map of the project.</p><h2>Follow the path of one request</h2><p>Find an entry point, trace a request through its view and data model, then follow the response back to the caller. One complete path teaches more than a quick scan of every folder.</p><ul><li>Read the setup instructions and environment variables.</li><li>Find the existing tests and run the narrowest useful group.</li><li>Look for recent changes before assuming a behavior is accidental.</li></ul><p>Write down what you learn. A few clear notes make the next change safer and help the next person get oriented faster.</p>",
        },
        {
            "title": "Small API Choices That Pay Off Later",
            "category": "Engineering",
            "tags": ("django", "python"),
            "excerpt": "Consistent names, useful errors, and deliberate pagination make APIs easier to keep using.",
            "content": "<p>Good APIs are comfortable to use long after the first endpoint ships. Their best qualities are often small decisions repeated consistently.</p><h2>Be predictable</h2><p>Use the same shape for similar responses. Make validation errors point to the field that needs attention, and keep collection endpoints paginated before the data set becomes large.</p><blockquote>Consistency is a feature people notice most when it is missing.</blockquote><p>Document the choices that affect clients, especially authentication, sorting, and how updates handle omitted fields. Future changes become much easier when the contract is clear.</p>",
        },
        {
            "title": "Useful Git Habits for Solo Builders",
            "category": "Tools",
            "tags": ("workflow",),
            "excerpt": "A few lightweight habits make it easier to understand and recover your own work.",
            "content": "<p>Git is useful even when you are the only person working on a project. Small, focused commits create checkpoints you can understand later.</p><h2>Keep each change legible</h2><p>Before a commit, inspect the diff and ask whether every changed line belongs to the same idea. A clear message should explain the intent, not just repeat a filename.</p><ol><li>Commit a working baseline before a risky refactor.</li><li>Review the staged diff, including generated files.</li><li>Use branches when exploring a change you may want to discard.</li></ol><p>These habits cost little time and make it easier to return to a project after a break.</p>",
        },
        {
            "title": "Make Accessibility Part of the First Draft",
            "category": "Career",
            "tags": ("accessibility", "javascript"),
            "excerpt": "Accessible interfaces are easier to use when they are considered while the interaction is being designed.",
            "content": "<p>Accessibility works best as part of the design process rather than a final checklist. Start with semantic HTML, visible focus, and labels that describe what a control does.</p><h2>Test the interaction, not only the page</h2><p>Try the experience with a keyboard. Check that dialogs return focus, buttons have clear names, and errors explain how to recover.</p><p>Small improvements help many people: a larger tap target, clearer contrast, or a form that does not erase its values after an error.</p>",
        },
        {
            "title": "Debugging by Shrinking the Problem",
            "category": "Engineering",
            "tags": ("python", "workflow"),
            "excerpt": "A repeatable failure and one changed variable can turn a vague bug into a useful clue.",
            "content": "<p>When a bug feels confusing, reduce the number of things that could be causing it. Capture the smallest steps that reproduce the behavior, then change one variable at a time.</p><h2>Make evidence easy to compare</h2><p>Record the input, expected result, actual result, and the exact environment. A short reproducer can reveal whether the issue lives in data, timing, permissions, or presentation.</p><p>Once fixed, keep the reproducer close to the code as a regression check. The debugging notes often become useful documentation too.</p>",
        },
        {
            "title": "Notes From My First Week With Django REST Framework",
            "category": "Engineering",
            "tags": ("django", "python"),
            "excerpt": "Serializers, viewsets, and permissions form a compact toolkit for building clear APIs.",
            "content": "<p>Django REST Framework brings familiar Django patterns into API work. Serializers define the data boundary, views coordinate requests, and permissions make access rules explicit.</p><h2>Start with the resource</h2><p>Model the resource first, then decide which fields a client may read or write. Keep server-owned fields such as an author or publication timestamp read-only.</p><p>When the endpoint behavior is clear, the frontend can stay simple and the API can be used by more than one kind of client.</p>",
        },
    )

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Demo data is disabled when DEBUG=False.")

        User = get_user_model()
        accounts = {}
        credentials = []
        for username, email, role in self.demo_users:
            user = User.objects.filter(username=username).first()
            if user is None:
                password = get_random_string(24)
                user = User.objects.create_user(
                    username=username,
                    email=email,
                    password=password,
                    role=role,
                )
                credentials.append((username, password, role))
            else:
                self.stdout.write(self.style.WARNING(
                    f"Keeping existing account {username} unchanged."
                ))
            accounts[username] = user

        category_map = {
            name: Category.objects.get_or_create(name=name)[0]
            for name in self.categories
        }
        tag_map = {
            name: Tag.objects.get_or_create(name=name)[0]
            for name in self.tags
        }

        authors = (accounts["demo_author"], accounts["demo_author2"])
        created_posts = []
        for index, story in enumerate(self.stories):
            author = authors[index % len(authors)]
            post = Post.objects.filter(author=author, title=story["title"]).first()
            if post is None:
                post = Post.objects.create(
                    author=author,
                    category=category_map[story["category"]],
                    title=story["title"],
                    excerpt=story["excerpt"],
                    content=story["content"],
                    status=Post.Status.PUBLISHED,
                    published_at=timezone.now(),
                )
                post.tags.set([tag_map[name] for name in story["tags"]])
            else:
                post.tags.add(*[tag_map[name] for name in story["tags"]])
            created_posts.append(post)

        draft_title = "A Weekend Reading List for Developers"
        draft, _ = Post.objects.get_or_create(
            author=accounts["demo_author"],
            title=draft_title,
            defaults={
                "category": category_map["Career"],
                "excerpt": "A draft to explore how reading outside your stack can sharpen your work.",
                "content": "<p>Collect a few articles, books, and talks that changed the way you approach a problem.</p>",
                "status": Post.Status.DRAFT,
            },
        )
        draft.tags.add(tag_map["workflow"])

        reader = accounts["demo_reader"]
        for post in created_posts[:3]:
            Comment.objects.get_or_create(
                post=post,
                author=reader,
                content="This was clear and useful. Thanks for sharing!",
            )
            Like.objects.get_or_create(post=post, user=reader)

        self.stdout.write(self.style.SUCCESS(
            f"Demo content ready: {len(created_posts)} published stories, one draft, "
            f"{len(self.categories)} categories, and {len(self.tags)} tags."
        ))
        if credentials:
            self.stdout.write("New demo account credentials (shown only this time):")
            for username, password, role in credentials:
                self.stdout.write(f"  {username} ({role})  password: {password}")
        else:
            self.stdout.write("No account passwords were changed or displayed.")
