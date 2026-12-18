"""Posts for Facebook and WhatsApp, for the dashboard and the staff app (docs/design/SOCIAL.md,
T32): /api/staff/<branch or "national">/posts/...

Writers (content editors, the minister, the media team) write, plan and mark where a post went;
the minister (or a national admin) approves or sends back. An approved post that is changed
needs approving again, unless the minister changes it. A post that has gone out can't be
changed or deleted: it is the record of what was said."""
import calendar
from datetime import date, datetime, time, timedelta

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, NotFound, PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from church_erp.accounts.auth_views import IsStaff
from church_erp.core.changes import record
from church_erp.core.models import Branch
from church_erp.workspace.notify import notify

from . import facebook_pages
from .image_sizes import delete_photo, save_photo
from .models import Activity, SocialPost
from .page_content import NATIONAL
from .social_posts import (
    FACEBOOK_MAX, LINK_MAX, NOTE_MAX, TITLE_MAX, WHATSAPP_MAX, approvers, can_approve, can_write, person_name,
    picture_for, post_link, stage_of,
)
from .social_posts import picture_file as read_picture

PICTURE_SIDE = 1600
SOURCE_WORDS = {
    "notice": "From a notice",
    "event": "From an event",
    "sermon": "From a sermon",
    "message": "From a daily message",
    "live": "From a live service",
    "": "Written here",
}
PLATFORMS = {"whatsapp": "WhatsApp", "facebook": "Facebook"}
WORD_FIELDS = ("title", "facebook_text", "whatsapp_text", "link")
# What a post planned on Facebook is made of (the picture is handled by its own action).
FACEBOOK_FIELDS = ("facebook_text", "link", "planned_for")
# Which posts each list shows (the dashboard's tabs).
TABS = {
    "drafts": Q(status="draft"),
    "waiting": Q(status="waiting"),
    "approved": Q(status="approved", posted_whatsapp_at__isnull=True, posted_facebook_at__isnull=True),
    "posted": Q(status="approved") & (Q(posted_whatsapp_at__isnull=False) | Q(posted_facebook_at__isnull=False)),
}
REMINDERS_MAX = 50
GONE_OUT = "This post has gone out, so it can't be changed. Write a new one if you need to."
LATE = "Please choose a time that hasn't passed."


class GoneOut(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = GONE_OUT


class FacebookStillHasIt(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = facebook_pages.STILL_THERE


class FacebookPostsIt(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Facebook posts this by itself, so it isn't marked by hand."


class NotApproved(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Only an approved post can go out. Send it to the minister first."


class PostSerializer(serializers.ModelSerializer):
    title = serializers.CharField(max_length=TITLE_MAX)
    facebook_text = serializers.CharField(max_length=FACEBOOK_MAX, allow_blank=True, required=False, trim_whitespace=False)
    whatsapp_text = serializers.CharField(max_length=WHATSAPP_MAX, allow_blank=True, required=False, trim_whitespace=False)
    link = serializers.CharField(max_length=LINK_MAX, allow_blank=True, required=False)
    planned_for = serializers.DateTimeField(allow_null=True, required=False)
    branch = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    source = serializers.SerializerMethodField()
    stage = serializers.SerializerMethodField()
    picture = serializers.SerializerMethodField()
    picture_from = serializers.SerializerMethodField()
    may_approve = serializers.SerializerMethodField()
    # So the app reminds the person who planned it (T33), and only them.
    planned_by_me = serializers.SerializerMethodField()
    # Whether the branch's Facebook page is connected, so approved posts go there by themselves (T34).
    facebook_by_itself = serializers.SerializerMethodField()

    class Meta:
        model = SocialPost
        fields = [
            "id", "branch", "source_kind", "source_id", "source", "title", "facebook_text", "whatsapp_text",
            "link", "picture", "picture_from", "status", "stage", "review_note", "written_by_name",
            "approved_by_name", "approved_at", "planned_for", "planned_by_name",
            "posted_whatsapp_at", "posted_whatsapp_by_name", "posted_facebook_at", "posted_facebook_by_name",
            "may_approve", "planned_by_me", "facebook_by_itself", "facebook_state", "facebook_url",
            "facebook_problem", "created_at", "updated_at",
        ]
        read_only_fields = [
            "source_kind", "source_id", "status", "review_note", "written_by_name", "approved_by_name",
            "approved_at", "planned_by_name", "posted_whatsapp_at", "posted_whatsapp_by_name",
            "posted_facebook_at", "posted_facebook_by_name", "facebook_state", "facebook_url", "facebook_problem",
            "created_at", "updated_at",
        ]

    def get_source(self, obj):
        return SOURCE_WORDS.get(obj.source_kind, "")

    def get_stage(self, obj):
        return stage_of(obj)

    def _picture(self, obj):
        cache = self.context.setdefault("pictures", {})
        if obj.pk not in cache:
            cache[obj.pk] = picture_for(obj, self.context.get("request"))
        return cache[obj.pk]

    def get_picture(self, obj):
        return self._picture(obj)[0]

    def get_picture_from(self, obj):
        return self._picture(obj)[1]

    def get_may_approve(self, obj):
        request = self.context.get("request")
        return bool(request and can_approve(request.user, obj.branch))

    def get_planned_by_me(self, obj):
        request = self.context.get("request")
        return bool(request and obj.planned_for and obj.planned_by_id == request.user.pk)

    def get_facebook_by_itself(self, obj):
        pages = self.context.setdefault("facebook_pages", {})
        if obj.branch_id not in pages:
            page = facebook_pages.page_for(obj.branch)
            pages[obj.branch_id] = bool(page and not page.broken_at and facebook_pages.is_set_up())
        return pages[obj.branch_id]

    def validate_title(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Please give the post a name.")
        return value

    def validate_link(self, value):
        value = value.strip()
        # http too: the site's own address is plain http on a computer used for testing.
        scheme, _, rest = value.partition("://")
        if value and (scheme not in ("https", "http") or len(rest) < 4 or any(c.isspace() for c in value)):
            raise serializers.ValidationError("Please use a whole web address that starts with http.")
        return value

    def validate_planned_for(self, value):
        if value is None:
            return value
        before = self.instance.planned_for if self.instance else None
        # Only a new time is checked, so a post planned for this morning can still be edited.
        if value != before and value < timezone.now() - timedelta(minutes=5):
            raise serializers.ValidationError(LATE)
        return value

    def validate(self, attrs):
        def final(key):
            return attrs[key] if key in attrs else getattr(self.instance, key, "")

        for key in ("facebook_text", "whatsapp_text"):
            if key in attrs:
                attrs[key] = attrs[key].replace("\r\n", "\n").strip()
        if not (final("facebook_text") or final("whatsapp_text")):
            raise serializers.ValidationError({"facebook_text": ["Please write the words for Facebook, WhatsApp or both."]})
        return attrs


class StaffPostViewSet(viewsets.ModelViewSet):
    serializer_class = PostSerializer
    permission_classes = [IsStaff]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        scope = kwargs["scope"]
        self.branch = None if scope == NATIONAL else get_object_or_404(Branch, slug=scope, is_active=True)
        if not can_write(request.user, self.branch) and not can_approve(request.user, self.branch):
            raise PermissionDenied("You can't manage this branch's posts.")

    def writer(self):
        if not can_write(self.request.user, self.branch):
            raise PermissionDenied("Only the branch's content editors, media team and minister write posts.")

    def approver(self):
        if not can_approve(self.request.user, self.branch):
            raise PermissionDenied("Only the branch's minister approves its posts.")

    def get_queryset(self):
        rows = SocialPost.objects.filter(branch=self.branch).select_related("branch")
        tab = self.request.query_params.get("tab")
        if self.action == "list" and tab in TABS:
            rows = rows.filter(TABS[tab])
            if tab == "approved":
                # What goes out soonest first; the unplanned after.
                return rows.order_by("planned_for", "-created_at", "-pk")
        return rows.order_by("-created_at", "-pk")

    def note(self, post, action, changes=()):
        record(self.request.user, "social", action, branch=self.branch, target=post.title, target_id=post.pk,
               changes=changes)
        self.tell(post, action, changes)

    def tell(self, post, action, changes):
        """Who needs to know, under the dashboard's bell and on their phone (T35)."""
        user, link = self.request.user, post_link(post)
        if action == "sent for approval" or (action == "changed" and "approval" in changes):
            again = " changed, and" if action == "changed" else ""
            notify(approvers(self.branch), "social", f"{post.title}:{again} waiting for your approval.", link,
                   actor=user, title="A post to approve")
        elif action == "sent back":
            notify([post.written_by], "social", f"{post.title}: sent back. {post.review_note}", link,
                   actor=user, title="Your post was sent back")
        elif action == "approved":
            notify([post.written_by], "social", f"{post.title}: approved by {post.approved_by_name}.", link,
                   actor=user, title="Your post was approved")

    def answer(self, post, code=status.HTTP_200_OK):
        return Response(self.get_serializer(post).data, status=code)

    # --- writing ---

    def create(self, request, *args, **kwargs):
        self.writer()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        extra = {"planned_by": user, "planned_by_name": person_name(user)} if serializer.validated_data.get("planned_for") else {}
        post = serializer.save(branch=self.branch, written_by=user, written_by_name=person_name(user), **extra)
        self.note(post, "added")
        return self.answer(post, status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        self.writer()
        post = self.get_object()
        if post.posted:
            raise GoneOut()
        serializer = self.get_serializer(post, data=request.data, partial=kwargs.get("partial", False))
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        changes = [key for key, value in data.items() if getattr(post, key) != value]
        if not changes:
            return self.answer(post)
        extra = self.approval_after_change(post, [key for key in changes if key in WORD_FIELDS])
        # What Facebook would post changes, or it goes back to the minister: take it back first.
        if any(key in FACEBOOK_FIELDS for key in changes) or extra.get("status") == "waiting":
            self.take_back(post)
        if "planned_for" in changes:
            extra.update(planned_by=request.user if data["planned_for"] else None,
                         planned_by_name=person_name(request.user) if data["planned_for"] else "")
        post = serializer.save(**extra)
        self.note(post, "changed", changes + (["approval"] if extra.get("status") == "waiting" else []))
        facebook_pages.sync(post)
        return self.answer(self.fresh(post))

    def take_back(self, post):
        """A post planned on Facebook comes back before it is changed, so the old one can't go out."""
        try:
            facebook_pages.take_back(post)
        except facebook_pages.StillThere:
            raise FacebookStillHasIt()

    def fresh(self, post):
        post.refresh_from_db()
        return post

    def approval_after_change(self, post, word_changes):
        """An approved post whose words change goes back to the minister, unless they changed it."""
        if not word_changes or post.status != "approved":
            return {}
        user = self.request.user
        if can_approve(user, self.branch):
            return {"approved_by_name": person_name(user), "approved_at": timezone.now()}
        return {"status": "waiting", "approved_by_name": "", "approved_at": None}

    def destroy(self, request, *args, **kwargs):
        self.writer()
        post = self.get_object()
        if post.posted:
            raise GoneOut()
        self.take_back(post)
        upload, title, pk = post.image, post.title, post.pk
        post.delete()
        delete_photo(upload)
        record(request.user, "social", "deleted", branch=self.branch, target=title, target_id=pk)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post", "delete"], parser_classes=[MultiPartParser])
    def picture(self, request, *args, **kwargs):
        """Use another picture (upload), or go back to the item's own (delete)."""
        self.writer()
        post = self.get_object()
        if post.posted:
            raise GoneOut()
        previous = post.image
        if request.method == "DELETE":
            if not previous:
                return self.answer(post)
            self.take_back(post)
            name = ""
        else:
            uploaded = request.FILES.get("image")
            if not uploaded:
                raise serializers.ValidationError({"image": ["Please choose a picture."]})
            self.take_back(post)
            try:
                name = save_photo(uploaded, PICTURE_SIDE, "social_posts")
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"image": exc.messages})
        extra = self.approval_after_change(post, ["picture"])
        try:
            SocialPost.objects.filter(pk=post.pk).update(image=name, updated_at=timezone.now(), **extra)
        except Exception:
            delete_photo(name)
            raise
        delete_photo(previous)
        post.refresh_from_db()
        self.note(post, "changed", ["picture"] + (["approval"] if extra.get("status") == "waiting" else []))
        facebook_pages.sync(post)
        return self.answer(self.fresh(post))

    @action(detail=True, url_path="picture-file")
    def picture_file(self, request, *args, **kwargs):
        """The picture as a file to save, so staff can post it by hand."""
        post = self.get_object()
        found = read_picture(post)
        if found is None:
            raise NotFound("This post has no picture to download.")
        data, content_type = found
        extension = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}.get(content_type, "bin")
        name = slugify(post.title)[:60] or "post"
        response = HttpResponse(data, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{name}.{extension}"'
        response["X-Content-Type-Options"] = "nosniff"
        return response

    # --- approval ---

    @action(detail=True, methods=["post"])
    def submit(self, request, *args, **kwargs):
        """Send it to the minister. A minister's own post needs no second approval."""
        self.writer()
        post = self.get_object()
        if post.status != "draft":
            return self.answer(post)
        if can_approve(request.user, self.branch):
            return self.approve_post(post)
        post.status, post.review_note = "waiting", ""
        post.save(update_fields=["status", "review_note", "updated_at"])
        self.note(post, "sent for approval")
        return self.answer(post)

    @action(detail=True, methods=["post"])
    def approve(self, request, *args, **kwargs):
        self.approver()
        post = self.get_object()
        if post.status == "approved":
            return self.answer(post)
        return self.approve_post(post)

    def approve_post(self, post):
        user = self.request.user
        post.status, post.review_note = "approved", ""
        post.approved_by_name, post.approved_at = person_name(user), timezone.now()
        post.save(update_fields=["status", "review_note", "approved_by_name", "approved_at", "updated_at"])
        self.note(post, "approved")
        # Planned and with a connected page: off to Facebook, to go out at its time.
        facebook_pages.sync(post)
        return self.answer(self.fresh(post))

    @action(detail=True, methods=["post"], url_path="send-back")
    def send_back(self, request, *args, **kwargs):
        self.approver()
        post = self.get_object()
        if post.posted:
            raise GoneOut()
        note = str(request.data.get("note", "")).replace("\r\n", "\n").strip()
        if not note:
            raise serializers.ValidationError({"note": ["Please say what to change."]})
        if len(note) > NOTE_MAX:
            raise serializers.ValidationError({"note": [f"Please keep this to {NOTE_MAX} characters."]})
        self.take_back(post)
        post.status, post.review_note = "draft", note
        post.approved_by_name, post.approved_at = "", None
        post.save(update_fields=["status", "review_note", "approved_by_name", "approved_at", "updated_at"])
        self.note(post, "sent back")
        return self.answer(post)

    # --- going out ---

    @action(detail=True, methods=["post"])
    def posted(self, request, *args, **kwargs):
        """Mark (or unmark) that it went out on WhatsApp or Facebook: {platform, done}."""
        self.writer()
        post = self.get_object()
        platform = request.data.get("platform")
        if platform not in PLATFORMS:
            raise serializers.ValidationError({"platform": ["Please say WhatsApp or Facebook."]})
        if post.status != "approved":
            raise NotApproved()
        if platform == "facebook" and post.facebook_state in ("scheduled", "published"):
            raise FacebookPostsIt()
        done = request.data.get("done", True) not in (False, "false", "0", 0)
        at, by = f"posted_{platform}_at", f"posted_{platform}_by_name"
        if bool(getattr(post, at)) == done:
            return self.answer(post)
        setattr(post, at, timezone.now() if done else None)
        setattr(post, by, person_name(request.user) if done else "")
        post.save(update_fields=[at, by, "updated_at"])
        self.note(post, f"{'posted' if done else 'not posted'} on {PLATFORMS[platform]}")
        return self.answer(post)

    # --- planning ---

    @action(detail=False)
    def calendar(self, request, *args, **kwargs):
        """One month (?month=2026-12): the posts planned in it and the branch's events, so they
        don't all land on one day."""
        today = timezone.localdate()
        try:
            year, month = (int(part) for part in request.query_params.get("month", "").split("-"))
            first = date(year, month, 1)
        except (TypeError, ValueError):
            first = today.replace(day=1)
        last = first.replace(day=calendar.monthrange(first.year, first.month)[1])
        zone = timezone.get_current_timezone()
        start = timezone.make_aware(datetime.combine(first, time.min), zone)
        end = timezone.make_aware(datetime.combine(last + timedelta(days=1), time.min), zone)
        posts = self.get_queryset().filter(planned_for__gte=start, planned_for__lt=end).order_by("planned_for", "pk")
        events = []
        if self.branch is not None:
            events = [
                {"id": e.pk, "title": e.title, "date": e.date.isoformat(), "start_time": e.start_time.strftime("%H:%M")}
                for e in Activity.objects.filter(branch=self.branch, date__gte=first, date__lte=last).order_by("date", "start_time")
            ]
        return Response({
            "month": f"{first:%Y-%m}",
            "today": today.isoformat(),
            "posts": self.get_serializer(posts, many=True).data,
            "events": events,
        })

    @action(detail=False)
    def reminders(self, request, *args, **kwargs):
        """The posts this person planned that are still to go out, for the phone's reminders (T33)."""
        rows = (SocialPost.objects.filter(branch=self.branch, planned_by=request.user, planned_for__gt=timezone.now(),
                                          posted_whatsapp_at__isnull=True, posted_facebook_at__isnull=True)
                .select_related("branch").order_by("planned_for", "pk")[:REMINDERS_MAX])
        return Response(self.get_serializer(rows, many=True).data)

    @action(detail=False)
    def summary(self, request, *args, **kwargs):
        """How many posts are in each list, how many were missed, and how many Facebook didn't take."""
        rows = SocialPost.objects.filter(branch=self.branch)
        counts = {tab: rows.filter(rule).count() for tab, rule in TABS.items()}
        start_of_today = timezone.make_aware(datetime.combine(timezone.localdate(), time.min))
        counts["missed"] = rows.filter(TABS["approved"], planned_for__lt=start_of_today).count()
        counts["sent_back"] = rows.filter(status="draft").exclude(review_note="").count()
        # Posts Facebook didn't take (T34): they need sharing from the phone.
        counts["facebook_problems"] = (rows.filter(status="approved", posted_facebook_at__isnull=True)
                                       .exclude(facebook_problem="").count())
        return Response(counts)
