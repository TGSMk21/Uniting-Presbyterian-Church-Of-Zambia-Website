from django.conf import settings
from django.db import models
from church_erp.core.models import Branch, Minister


class Sermon(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='sermons')
    minister = models.ForeignKey(Minister, on_delete=models.SET_NULL, null=True, blank=True, related_name='sermons')
    title = models.CharField(max_length=300)
    series = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    video_id = models.CharField("YouTube Video ID", max_length=50, blank=True)
    duration = models.CharField(max_length=20, blank=True, help_text="ISO 8601, set by the YouTube sync")
    transcript = models.TextField(blank=True, help_text="Full sermon text for embedding/search")
    reference_verse = models.CharField(max_length=100, blank=True)
    preached_at = models.DateTimeField()
    is_live = models.BooleanField(default=False)
    is_hidden = models.BooleanField(
        default=False,
        help_text="Left off the public website. Sermons from YouTube are hidden rather than deleted, "
                  "because the sync would bring them back.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-preached_at']
        constraints = [
            models.UniqueConstraint(
                fields=['branch', 'video_id'],
                condition=~models.Q(video_id=''),
                name='unique_video_per_branch',
            ),
        ]

    def __str__(self):
        return self.title


class Project(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='projects')
    title = models.CharField(max_length=300)
    status = models.CharField(max_length=20, choices=[
        ('ONGOING', 'Ongoing'), ('COMPLETED', 'Completed'), ('PENDING', 'Pending')
    ], default='PENDING')
    description = models.TextField()
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    progress = models.IntegerField(default=0, help_text="Percentage 0-100")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.title


class Activity(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='activities')
    title = models.CharField(max_length=300)
    start_time = models.TimeField()
    end_time = models.TimeField()
    date = models.DateField()
    details = models.TextField()
    location = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "activities"
        ordering = ['date']

    def __str__(self):
        return self.title


class ItemPhoto(models.Model):
    """A photo of a project or activity, shown on the website (owner's request, 2026-11-08).
    Uploaded through the staff API, which checks and re-saves it as WebP."""
    image = models.ImageField(upload_to='item_photos/')
    order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True
        ordering = ['order', 'pk']


class ProjectPhoto(ItemPhoto):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='photos')


class ActivityPhoto(ItemPhoto):
    activity = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name='photos')


class PageContent(models.Model):
    """Changed wording for one page; see page_content.py. No branch means the national site."""
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, null=True, blank=True, related_name='page_content')
    page = models.CharField(max_length=50)
    fields = models.JSONField(default=dict)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "page content"
        constraints = [
            models.UniqueConstraint(
                fields=['branch', 'page'], condition=models.Q(branch__isnull=False), name='unique_page_per_branch',
            ),
            models.UniqueConstraint(
                fields=['page'], condition=models.Q(branch__isnull=True), name='unique_national_page',
            ),
        ]

    def __str__(self):
        return f"{self.branch or 'National'}: {self.page}"


class Announcement(models.Model):
    """A general announcement on a branch's home page (owner's request, 2026-11-08).

    Shown from `starts_on` until `ends_on` (or until removed); pinned ones first."""
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='announcements')
    title = models.CharField(max_length=200)
    body = models.TextField(max_length=2000)
    starts_on = models.DateField(help_text="Shown on the website from this day")
    ends_on = models.DateField(null=True, blank=True, help_text="Taken off the website after this day; empty keeps it up")
    is_pinned = models.BooleanField(default=False, help_text="Keep it at the top")
    # Sent to the phones of the branch's members who turned on notices (T35); chosen when made.
    send_to_phones = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-is_pinned', '-starts_on', '-created_at']

    def __str__(self):
        return self.title


class Hymn(models.Model):
    """One hymn in a church-wide collection (MOBILE_APP_PLAN.md, Phase 6).

    Collections are national, not per branch. Texts are entered through the
    dashboard only, once the church has the right to publish them (Decision 1)."""
    TUMBUKA = 'tumbuka'
    CHEWA = 'chewa'
    ENGLISH = 'english'
    COLLECTIONS = [
        (TUMBUKA, 'Tumbuka Hymns'),
        (CHEWA, 'Chewa Hymns'),
        (ENGLISH, 'English Hymns'),
    ]

    collection = models.CharField(max_length=20, choices=COLLECTIONS)
    number = models.PositiveIntegerField()
    title = models.CharField(max_length=300)
    verses = models.JSONField(default=list, help_text="List of verse texts, in order")
    chorus = models.TextField(blank=True)
    notes = models.TextField(blank=True, help_text="Optional note, e.g. the year or author")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['collection', 'number']
        constraints = [
            models.UniqueConstraint(fields=['collection', 'number'], name='unique_hymn_per_collection'),
        ]

    def __str__(self):
        return f"{self.get_collection_display()} {self.number}: {self.title}"


class YouTubeConnection(models.Model):
    """A branch's YouTube channel, connected by signing in with Google (docs/design/STAFF-APP.md, T30).

    Google's permission (a refresh token) is kept encrypted (content/youtube_connect.py). It never
    leaves the server: the app and the dashboard only see the channel's name."""
    branch = models.OneToOneField(Branch, on_delete=models.CASCADE, related_name='youtube_connection')
    channel_id = models.CharField(max_length=40, unique=True)
    channel_title = models.CharField(max_length=200, blank=True)
    refresh_token = models.TextField(help_text="Encrypted")
    scope = models.CharField(max_length=500, blank=True)
    connected_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                     related_name='+')
    # Kept as written, so it outlives the account.
    connected_by_name = models.CharField(max_length=150, blank=True)
    connected_at = models.DateTimeField()
    # When Google stopped accepting the permission (the owner removed it, or it lapsed while the
    # Google project is unverified). Someone connects again to fix it.
    broken_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.branch.name}: {self.channel_title or self.channel_id}"


class YouTubeConnectAttempt(models.Model):
    """One trip to Google's sign-in page. Single use, for the person who started it, for 15 minutes."""
    state_hash = models.CharField(max_length=64, unique=True)
    code_verifier = models.CharField(max_length=128)
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='+')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)


class LiveBroadcast(models.Model):
    """A live service started from the app on a branch's YouTube channel, Facebook page, or both
    through the live relay server (docs/design/STAFF-APP.md).

    Stream keys are never kept here: YouTube, Facebook and the relay give them out again for a
    phone continuing the stream, and revoke them when the broadcast ends."""
    PRIVACY = [("public", "Anyone"), ("unlisted", "Only people with the link")]
    DESTINATIONS = [
        ("youtube", "YouTube"),
        ("facebook", "Facebook"),
        ("both", "YouTube and Facebook"),
    ]

    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name="live_broadcasts")
    destination = models.CharField(max_length=16, choices=DESTINATIONS, default="youtube")
    broadcast_id = models.CharField(max_length=64, unique=True, null=True, blank=True)
    stream_id = models.CharField(max_length=128, blank=True, default="")
    facebook_video_id = models.CharField(max_length=64, blank=True, default="")
    facebook_watch_url = models.URLField(max_length=500, blank=True, default="")
    relay_session_id = models.CharField(max_length=64, blank=True, default="")
    title = models.CharField(max_length=100)
    privacy = models.CharField(max_length=10, choices=PRIVACY, default="public")
    started_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
    )
    started_by_name = models.CharField(max_length=200, blank=True)
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    ended_by_name = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["-started_at"]
        constraints = [
            # One live service at a time per branch.
            models.UniqueConstraint(
                fields=["branch"], condition=models.Q(ended_at__isnull=True), name="one_open_broadcast_per_branch",
            ),
        ]

    def __str__(self):
        return f"{self.title} ({self.branch.name})"

    @property
    def watch_url(self):
        if self.broadcast_id:
            return f"https://www.youtube.com/watch?v={self.broadcast_id}"
        return self.facebook_watch_url


class SocialPost(models.Model):
    """A post for Facebook and WhatsApp (docs/design/SOCIAL.md, T32). Made by itself from a
    branch's notice, event, sermon, daily message or live service, or written from nothing; the
    branch's minister approves it, someone plans when it goes out, and marks where it went.
    `branch` is empty for the national church's posts."""
    SOURCES = [
        ("notice", "Notice"),
        ("event", "Event"),
        ("sermon", "Sermon"),
        ("message", "Daily message"),
        ("live", "Live service"),
    ]
    STATUSES = [
        ("draft", "Draft"),
        ("waiting", "Waiting for approval"),
        ("approved", "Approved"),
    ]

    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, null=True, blank=True, related_name="social_posts")
    source_kind = models.CharField(max_length=10, choices=SOURCES, blank=True)
    source_id = models.PositiveIntegerField(null=True, blank=True)
    title = models.CharField(max_length=200)
    facebook_text = models.TextField(blank=True)
    whatsapp_text = models.TextField(blank=True)
    link = models.CharField(max_length=500, blank=True)
    image = models.CharField(max_length=300, blank=True, help_text="An uploaded picture, instead of the item's own")
    status = models.CharField(max_length=10, choices=STATUSES, default="draft")
    review_note = models.TextField(blank=True, help_text="Why the minister sent it back")
    written_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name="+")
    written_by_name = models.CharField(max_length=200, blank=True)
    approved_by_name = models.CharField(max_length=200, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    planned_for = models.DateTimeField(null=True, blank=True)
    planned_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name="+")
    planned_by_name = models.CharField(max_length=200, blank=True)
    posted_whatsapp_at = models.DateTimeField(null=True, blank=True)
    posted_whatsapp_by_name = models.CharField(max_length=200, blank=True)
    posted_facebook_at = models.DateTimeField(null=True, blank=True)
    posted_facebook_by_name = models.CharField(max_length=200, blank=True)
    # Handed to the branch's connected Facebook page (T34), which posts it at its time by itself.
    FACEBOOK_STATES = [
        ("", "Not handed to Facebook"),
        ("scheduled", "Facebook posts it at its time"),
        ("published", "On Facebook"),
        ("failed", "Facebook didn't take it"),
    ]
    facebook_state = models.CharField(max_length=10, choices=FACEBOOK_STATES, blank=True, default="")
    # The photo or post Facebook made (deleted to cancel it), and the post's own ID for its link.
    facebook_object_id = models.CharField(max_length=100, blank=True)
    facebook_post_id = models.CharField(max_length=100, blank=True)
    facebook_url = models.CharField(max_length=500, blank=True)
    # What was handed over (words, picture and time), so a change hands it over again.
    facebook_fingerprint = models.CharField(max_length=64, blank=True)
    # Plain words for staff when Facebook refused it or didn't answer.
    facebook_problem = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            # One post made by itself per item, however often the item is saved.
            models.UniqueConstraint(
                fields=["source_kind", "source_id"],
                condition=~models.Q(source_kind=""),
                name="one_post_per_item",
            ),
        ]
        indexes = [models.Index(fields=["branch", "planned_for"])]

    def __str__(self):
        return self.title

    @property
    def posted(self):
        return bool(self.posted_whatsapp_at or self.posted_facebook_at)


class FacebookPage(models.Model):
    """A branch's Facebook page, or the national church's, connected by signing in with Facebook
    (docs/design/SOCIAL.md, stage 2, T34). Approved posts planned for a time are handed to it, and
    Facebook posts them then by itself.

    The page's access token is kept encrypted (content/facebook_pages.py) and never leaves the
    server: the dashboard and the app only see the page's name."""
    branch = models.OneToOneField(Branch, on_delete=models.CASCADE, null=True, blank=True, related_name="facebook_page")
    # The national church's page has no branch; there is at most one.
    national = models.BooleanField(default=False)
    page_id = models.CharField(max_length=40, unique=True)
    page_name = models.CharField(max_length=200, blank=True)
    page_token = models.TextField(help_text="Encrypted")
    # The connecting person's ID for this app on Facebook, so their removing UPCZ from Facebook,
    # or asking Facebook to delete their data, removes the pages they connected.
    facebook_user = models.CharField(max_length=40, blank=True, db_index=True)
    connected_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                     related_name="+")
    connected_by_name = models.CharField(max_length=150, blank=True)
    connected_at = models.DateTimeField()
    # When Facebook stopped accepting the token (the page's admin removed UPCZ, or their role
    # changed). Someone connects again to fix it.
    broken_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["national"], condition=models.Q(national=True), name="one_national_facebook_page"),
            models.CheckConstraint(
                condition=models.Q(national=True, branch__isnull=True) | models.Q(national=False, branch__isnull=False),
                name="facebook_page_is_national_or_a_branchs",
            ),
        ]

    def __str__(self):
        return f"{self.branch.name if self.branch_id else 'National'}: {self.page_name or self.page_id}"


class FacebookConnectAttempt(models.Model):
    """One trip to Facebook's sign-in page. Single use, for the person who started it, for 15
    minutes. When the person looks after several pages, it holds their Facebook permission
    (encrypted) until they choose one, then forgets it."""
    state_hash = models.CharField(max_length=64, unique=True)
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    national = models.BooleanField(default=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    # Choosing among several pages: a second single-use key, the pages offered and the permission.
    choice_hash = models.CharField(max_length=64, blank=True, db_index=True)
    pages = models.JSONField(default=list, blank=True)
    user_token = models.TextField(blank=True, help_text="Encrypted; emptied once a page is chosen")
    facebook_user = models.CharField(max_length=40, blank=True)
    chosen_at = models.DateTimeField(null=True, blank=True)


class FacebookDeletion(models.Model):
    """A request from Facebook to delete what UPCZ holds for one person (Meta's data deletion
    callback, T34). Only a hash of their Facebook ID is kept, with what was removed, so they can
    look up the request by its code."""
    code = models.CharField(max_length=40, unique=True)
    facebook_user_hash = models.CharField(max_length=64)
    requested_at = models.DateTimeField(auto_now_add=True)
    pages_removed = models.PositiveIntegerField(default=0)


class PushDevice(models.Model):
    """A phone that gets push notifications (T35): its token from Firebase, its branch, what the
    member turned on, and the staff sign-in it belongs to, if any. No name, email or number."""
    token = models.CharField(max_length=512, unique=True)
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    live = models.BooleanField(default=False)
    # The day's message from the branch's minister, with its verse.
    daily = models.BooleanField(default=False)
    events = models.BooleanField(default=False)
    notices = models.BooleanField(default=False)
    session = models.ForeignKey(
        "accounts.AppSession", on_delete=models.SET_NULL, null=True, blank=True, related_name="push_devices",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField()

    class Meta:
        indexes = [models.Index(fields=["branch", "live"]), models.Index(fields=["branch", "notices"])]

    def __str__(self):
        return f"Phone {self.pk}"


class PushMessage(models.Model):
    """One push notification in the outbox (T35): to a branch's members (live, daily, event, notice) or to one
    staff member (staff). Sent once, from `send_after`, and dropped if not sent by `expires_at`."""
    KINDS = [("live", "Live now"), ("daily", "Daily message and verse"), ("event", "New event"),
             ("notice", "New notice"), ("staff", "Staff")]
    OUTCOMES = [("sent", "Sent"), ("dropped", "Dropped")]

    key = models.CharField(max_length=100, unique=True)
    kind = models.CharField(max_length=10, choices=KINDS)
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    person = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name="+",
    )
    # What it is about, to check it is still wanted when it goes: a video id, a notice, a daily
    # message, an event, a post, or "draft:<id>" for a daily message waiting to be checked.
    ref = models.CharField(max_length=64, blank=True)
    title = models.CharField(max_length=200)
    body = models.CharField(max_length=400, blank=True)
    data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    send_after = models.DateTimeField()
    expires_at = models.DateTimeField()
    finished_at = models.DateTimeField(null=True, blank=True)
    outcome = models.CharField(max_length=10, choices=OUTCOMES, blank=True)
    reached = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["send_after", "pk"]
        indexes = [models.Index(fields=["finished_at", "send_after"])]

    def __str__(self):
        return self.key
