"""Sermons, projects, activities, ministers and service times, managed by branch
staff from the dashboard.

The public addresses (/api/sermons/ and so on) are read-only, so every change goes
through here, under /api/staff/<branch>/. Who may manage a branch follows the same
rule as its pages (`page_content.can_edit`).
"""
import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from urllib.parse import parse_qs, urlsplit

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from church_erp.accounts.auth_views import IsStaff
from church_erp.core.changes import changed, editable_names, record, row_title
from church_erp.core.models import Branch, Minister, ServiceTime
from church_erp.core.social_links import clean_facebook, clean_whatsapp

from .image_sizes import delete_photo, save_photo, srcset
from .models import Activity, ActivityPhoto, Announcement, Project, ProjectPhoto, Sermon
from .page_content import can_edit
from .serializers import PhotoSerializer
from .staff_export import EXPORT_LIMIT, csv_response, export_filename
from .push import forget_notice, notice_phones, queue_notice
from .social_posts import forget_item, post_for_event, post_for_notice, post_for_sermon
from .youtube_lookup import look_up

VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
YOUTUBE_HOSTS = {
    "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
    "youtube-nocookie.com", "www.youtube-nocookie.com",
}
VIDEO_PATHS = {"live", "shorts", "embed", "v"}
LONG_TEXT = 5000  # YouTube's own limit for a description
MINISTER_PHOTO_SIDE = 800
# Photos of projects and activities (owner's request, 2026-11-08).
ITEM_PHOTO_SIDE = 1600
MAX_ITEM_PHOTOS = 12
MAX_ORDER = 999


def video_id_from(text):
    """The video ID in a YouTube link, or a bare ID; None for anything else."""
    text = text.strip()
    if VIDEO_ID.fullmatch(text):
        return text
    try:
        url = urlsplit(text if "://" in text else f"https://{text}")
        host = url.hostname or ""
    except ValueError:
        return None
    if url.scheme not in ("http", "https"):
        return None
    parts = [part for part in url.path.split("/") if part]
    candidate = ""
    if host == "youtu.be" and parts:
        candidate = parts[0]
    elif host in YOUTUBE_HOSTS:
        if parts == ["watch"]:
            candidate = parse_qs(url.query).get("v", [""])[0]
        elif len(parts) >= 2 and parts[0] in VIDEO_PATHS:
            candidate = parts[1]
    return candidate if VIDEO_ID.fullmatch(candidate) else None


class SermonSerializer(serializers.ModelSerializer):
    # A YouTube link or ID, only when adding: changing it later would leave the
    # sync to import the old video again.
    video = serializers.CharField(write_only=True, max_length=300)
    description = serializers.CharField(max_length=LONG_TEXT, allow_blank=True, required=False)

    class Meta:
        model = Sermon
        fields = [
            "id", "title", "series", "reference_verse", "description", "preached_at",
            "video", "video_id", "duration", "is_live", "is_hidden",
        ]
        read_only_fields = ["video_id", "duration", "is_live"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if isinstance(self.instance, Sermon):
            self.fields.pop("video")

    def validate_video(self, value):
        video_id = video_id_from(value)
        if not video_id:
            raise serializers.ValidationError("Please paste the link to a YouTube video.")
        if Sermon.objects.filter(branch=self.context["branch"], video_id=video_id).exists():
            raise serializers.ValidationError("This video is already in your sermons.")
        return video_id

    def create(self, validated_data):
        validated_data["video_id"] = validated_data.pop("video")
        try:
            with transaction.atomic():
                return super().create(validated_data)
        except IntegrityError:
            # Added by someone else, or by the YouTube sync, a moment ago.
            raise serializers.ValidationError({"video": ["This video is already in your sermons."]})


class ProjectSerializer(serializers.ModelSerializer):
    description = serializers.CharField(max_length=LONG_TEXT)
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = ["id", "title", "status", "description", "start_date", "end_date", "progress", "photos"]
        extra_kwargs = {"progress": {"min_value": 0, "max_value": 100}}

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": ["The end date can't be before the start date."]})
        return attrs


class ActivitySerializer(serializers.ModelSerializer):
    details = serializers.CharField(max_length=LONG_TEXT)
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Activity
        fields = ["id", "title", "date", "start_time", "end_time", "details", "location", "photos"]

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": ["The end time must be after the start time."]})
        return attrs


class AnnouncementStaffSerializer(serializers.ModelSerializer):
    title = serializers.CharField(max_length=200)
    body = serializers.CharField(max_length=2000)
    # What happened to its message to members' phones (T35): None, or {state, count, at}.
    phones = serializers.SerializerMethodField()

    class Meta:
        model = Announcement
        fields = ["id", "title", "body", "starts_on", "ends_on", "is_pinned", "send_to_phones", "phones"]

    def get_fields(self):
        fields = super().get_fields()
        # Chosen when the notice is made; a message already on its way can't be taken back.
        if self.instance is not None:
            fields["send_to_phones"].read_only = True
        return fields

    def get_phones(self, obj):
        return notice_phones(obj)

    def validate(self, attrs):
        start = attrs.get("starts_on", getattr(self.instance, "starts_on", None))
        end = attrs.get("ends_on", getattr(self.instance, "ends_on", None))
        if start and end and end < start:
            raise serializers.ValidationError({"ends_on": ["The last day can't be before the first day."]})
        return attrs


class BranchContentViewSet(viewsets.ModelViewSet):
    """One branch's rows, chosen by the branch slug in the address."""
    permission_classes = [IsStaff]
    # ?ordering= is only allowed on the fields each list names (Task 7.3).
    ordering_fields = []

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.branch = get_object_or_404(Branch, slug=kwargs["scope"], is_active=True)
        if not can_edit(request.user, self.branch):
            raise PermissionDenied("You can't manage this branch's content.")

    def get_queryset(self):
        return self.queryset.filter(branch=self.branch)

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "branch": getattr(self, "branch", None)}

    def perform_create(self, serializer):
        serializer.save(branch=self.branch)

    # Every change is kept in the change history (core/changes.py).
    def section_name(self):
        return self.basename.removeprefix("staff-")

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        record(request.user, self.section_name(), "added", branch=self.branch,
               target=row_title(response.data), target_id=response.data.get("id"))
        return response

    def update(self, request, *args, **kwargs):
        serializer = self.get_serializer(self.get_object())
        before, names = dict(serializer.data), editable_names(serializer)
        response = super().update(request, *args, **kwargs)
        changes = changed(before, response.data, names)
        if changes:
            record(request.user, self.section_name(), "changed", branch=self.branch,
                   target=row_title(response.data), target_id=response.data.get("id"), changes=changes)
        return response

    def destroy(self, request, *args, **kwargs):
        row = self.get_object()
        title = row_title(self.get_serializer(row).data)
        response = super().destroy(request, *args, **kwargs)
        record(request.user, self.section_name(), "deleted", branch=self.branch, target=title, target_id=row.pk)
        return response

    # Left out of the CSV export, such as links that give access to private files.
    export_exclude = ()

    @action(detail=False)
    def export(self, request, *args, **kwargs):
        """The section's rows as a CSV file: the same rows the list shows, all pages."""
        rows = self.filter_queryset(self.get_queryset())[:EXPORT_LIMIT]
        serializer = self.get_serializer(rows, many=True)
        fields = {
            name: field for name, field in serializer.child.fields.items()
            if not field.write_only and name not in self.export_exclude
        }
        section = self.basename.removeprefix("staff-")
        return csv_response(serializer.data, fields, export_filename(self.branch, section))


class StaffSermonViewSet(BranchContentViewSet):
    # No deleting: the YouTube sync would bring the sermon back. Staff hide it instead.
    http_method_names = ["get", "post", "put", "patch", "head", "options"]
    queryset = Sermon.objects.order_by("-preached_at", "-pk")
    serializer_class = SermonSerializer
    ordering_fields = ["preached_at", "title"]

    def perform_create(self, serializer):
        super().perform_create(serializer)
        post_for_sermon(serializer.instance, self.request.user)

    @action(detail=False, url_path="youtube")
    def youtube(self, request, *args, **kwargs):
        """A video's title, date and picture from YouTube, to check before adding
        it (?video=<link or ID>). Adds nothing."""
        video_id = video_id_from(request.query_params.get("video", "")[:300])
        if not video_id:
            raise ValidationError({"video": ["Please paste the link to a YouTube video."]})
        existing = Sermon.objects.filter(branch=self.branch, video_id=video_id).first()
        if existing:
            # With the sermon's number, so the app can open it instead.
            return Response({
                "video": ["This video is already in your sermons."],
                "sermon": existing.pk,
            }, status=status.HTTP_400_BAD_REQUEST)
        found = look_up(video_id)
        return Response({"video_id": video_id, "state": found.state, **found.details})


class ItemPhotosMixin:
    """Adding and removing an item's photos (owner's request, 2026-11-08).
    `photo_model` and `photo_link` name the photo table and its link to the item."""
    export_exclude = ("photos",)

    def photo_answer(self, item):
        rows = self.photo_model.objects.filter(**{self.photo_link: item}).order_by("order", "pk")
        return Response({"photos": PhotoSerializer(rows, many=True, context=self.get_serializer_context()).data})

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser])
    def photos(self, request, *args, **kwargs):
        item = self.get_object()
        uploaded = request.FILES.get("image")
        if not uploaded:
            raise serializers.ValidationError({"image": ["Please choose a photo."]})
        existing = self.photo_model.objects.filter(**{self.photo_link: item})
        if existing.count() >= MAX_ITEM_PHOTOS:
            raise serializers.ValidationError({"image": [f"Each one can have up to {MAX_ITEM_PHOTOS} photos. Remove one first."]})
        try:
            name = save_photo(uploaded, ITEM_PHOTO_SIDE, "item_photos")
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"image": exc.messages})
        try:
            last = existing.order_by("-order").values_list("order", flat=True).first()
            self.photo_model.objects.create(**{self.photo_link: item}, image=name, order=(last + 1) if last is not None else 0)
        except Exception:
            delete_photo(name)
            raise
        record(request.user, self.section_name(), "changed", branch=self.branch, target=item.title,
               target_id=item.pk, changes=["photos"])
        answer = self.photo_answer(item)
        answer.status_code = status.HTTP_201_CREATED
        return answer

    @action(detail=True, methods=["delete"], url_path=r"photos/(?P<photo_id>[0-9]+)", url_name="photo")
    def remove_photo(self, request, *args, photo_id=None, **kwargs):
        item = self.get_object()
        photo = get_object_or_404(self.photo_model, pk=photo_id, **{self.photo_link: item})
        name = photo.image.name
        photo.delete()
        delete_photo(name)
        record(request.user, self.section_name(), "changed", branch=self.branch, target=item.title,
               target_id=item.pk, changes=["photos"])
        return self.photo_answer(item)

    def perform_destroy(self, instance):
        names = list(self.photo_model.objects.filter(**{self.photo_link: instance}).values_list("image", flat=True))
        instance.delete()
        for name in names:
            delete_photo(name)


class StaffProjectViewSet(ItemPhotosMixin, BranchContentViewSet):
    photo_model, photo_link = ProjectPhoto, "project"
    queryset = Project.objects.prefetch_related("photos").order_by("-created_at", "-pk")
    serializer_class = ProjectSerializer
    ordering_fields = ["start_date", "title"]


class StaffActivityViewSet(ItemPhotosMixin, BranchContentViewSet):
    photo_model, photo_link = ActivityPhoto, "activity"
    queryset = Activity.objects.prefetch_related("photos").order_by("-date", "-start_time", "-pk")
    serializer_class = ActivitySerializer
    ordering_fields = ["date", "title"]

    def perform_create(self, serializer):
        super().perform_create(serializer)
        post_for_event(serializer.instance, self.request.user)

    def perform_destroy(self, instance):
        pk = instance.pk
        super().perform_destroy(instance)
        forget_item("event", pk)


class MinisterSerializer(serializers.ModelSerializer):
    bio = serializers.CharField(max_length=LONG_TEXT, allow_blank=True, required=False)
    style_notes = serializers.CharField(max_length=LONG_TEXT, allow_blank=True, required=False)
    # Which login they use (Task 7.1); linked by superusers on the staff page.
    account_username = serializers.CharField(source="account.username", read_only=True, default="")
    photo_srcset = serializers.SerializerMethodField()

    class Meta:
        model = Minister
        fields = ["id", "name", "bio", "order", "photo", "photo_srcset", "ai_drafts", "style_notes", "account_username"]
        # Photos change through their own upload, which checks them.
        read_only_fields = ["photo"]
        extra_kwargs = {"order": {"min_value": 0, "max_value": MAX_ORDER}}

    def get_photo_srcset(self, obj):
        if not obj.photo or not obj.photo.name:
            return ""
        request = self.context.get("request")

        def url_for(name):
            url = default_storage.url(name)
            return request.build_absolute_uri(url) if request else url

        return srcset(obj.photo.name, url_for)


class ServiceTimeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceTime
        fields = ["id", "day", "title", "start_time", "end_time", "location", "details", "order"]
        extra_kwargs = {"order": {"min_value": 0, "max_value": MAX_ORDER}}

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": ["The end time must be after the start time."]})
        return attrs


class HasDailyMessages(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = (
        "This minister has daily messages, so they can't be deleted. "
        "Move their messages to another minister, or delete them, first."
    )


class HasWrittenSermons(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = (
        "This minister has written sermons, so they can't be deleted. "
        "Delete their written sermons first."
    )


class StaffMinisterViewSet(BranchContentViewSet):
    queryset = Minister.objects.order_by("order", "name", "pk")
    serializer_class = MinisterSerializer

    def perform_destroy(self, instance):
        # Deleting a minister would delete their daily messages with them.
        if instance.daily_messages.exists():
            raise HasDailyMessages()
        if instance.sermon_documents.exists():
            raise HasWrittenSermons()
        photo = instance.photo.name
        instance.delete()
        delete_photo(photo)

    @action(detail=True, methods=["post", "delete"], parser_classes=[MultiPartParser])
    def photo(self, request, *args, **kwargs):
        minister = self.get_object()
        previous = minister.photo.name
        if request.method == "DELETE":
            Minister.objects.filter(pk=minister.pk).update(photo="")
            delete_photo(previous)
            record(request.user, "ministers", "changed", branch=self.branch, target=minister.name,
                   target_id=minister.pk, changes=["photo"])
            return Response({"url": ""})

        uploaded = request.FILES.get("image")
        if not uploaded:
            raise serializers.ValidationError({"image": ["Please choose a photo."]})
        try:
            name = save_photo(uploaded, MINISTER_PHOTO_SIDE, "ministers")
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"image": exc.messages})
        try:
            Minister.objects.filter(pk=minister.pk).update(photo=name)
        except Exception:
            delete_photo(name)
            raise
        delete_photo(previous)
        record(request.user, "ministers", "changed", branch=self.branch, target=minister.name,
               target_id=minister.pk, changes=["photo"])
        return Response({"url": request.build_absolute_uri(default_storage.url(name))})


class StaffServiceTimeViewSet(BranchContentViewSet):
    queryset = ServiceTime.objects.order_by("order", "start_time", "pk")
    serializer_class = ServiceTimeSerializer


# Branch details: contact details, the map position for Find a Branch, and where the branch posts
# on Facebook and WhatsApp (T32).
# The name, address in the website and YouTube channel stay with superusers in the admin.
ZAMBIA_LATITUDE = (Decimal("-18.5"), Decimal("-8.0"))
ZAMBIA_LONGITUDE = (Decimal("21.5"), Decimal("34.0"))
PHONE = re.compile(r"[0-9+()\- ]*")


class PositionField(serializers.DecimalField):
    """Six decimal places is about 10 cm. A map click gives more, so they're rounded."""

    def __init__(self, **kwargs):
        super().__init__(max_digits=9, decimal_places=6, allow_null=True, required=False, **kwargs)

    def to_internal_value(self, data):
        try:
            data = Decimal(str(data).strip()).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)
        except (InvalidOperation, ValueError):
            self.fail("invalid")
        return super().to_internal_value(data)


def _social(clean, value):
    try:
        return clean(value)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(exc.messages)


class BranchDetailsSerializer(serializers.ModelSerializer):
    address = serializers.CharField(max_length=500, allow_blank=True, required=False)
    latitude = PositionField()
    longitude = PositionField()

    class Meta:
        model = Branch
        fields = [
            "name", "slug", "contact_email", "contact_phone", "address", "latitude", "longitude",
            "location_confirmed", "facebook_url", "whatsapp_url",
        ]
        read_only_fields = ["name", "slug"]
        # Checked (and tidied) by the methods below.
        extra_kwargs = {"facebook_url": {"validators": []}, "whatsapp_url": {"validators": []}}

    def validate_facebook_url(self, value):
        return _social(clean_facebook, value)

    def validate_whatsapp_url(self, value):
        return _social(clean_whatsapp, value)

    def validate_contact_phone(self, value):
        if not PHONE.fullmatch(value):
            raise serializers.ValidationError("Please use only numbers, spaces and + - ( ).")
        return value

    def validate(self, attrs):
        def final(key):
            return attrs[key] if key in attrs else getattr(self.instance, key)

        latitude, longitude = final("latitude"), final("longitude")
        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError({"latitude": ["Please give both parts of the position, or clear both."]})
        if latitude is not None and not (
            ZAMBIA_LATITUDE[0] <= latitude <= ZAMBIA_LATITUDE[1]
            and ZAMBIA_LONGITUDE[0] <= longitude <= ZAMBIA_LONGITUDE[1]
        ):
            raise serializers.ValidationError({"latitude": ["This position is outside Zambia. Please check it."]})
        if final("location_confirmed") and latitude is None:
            raise serializers.ValidationError({"location_confirmed": ["Set the map position before confirming it."]})
        return attrs


class BranchDetailsView(APIView):
    permission_classes = [IsStaff]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.branch = get_object_or_404(Branch, slug=kwargs["scope"], is_active=True)
        if not can_edit(request.user, self.branch):
            raise PermissionDenied("You can't manage this branch's details.")

    def get(self, request, scope):
        return Response(BranchDetailsSerializer(self.branch).data)

    def patch(self, request, scope):
        serializer = BranchDetailsSerializer(self.branch, data=request.data, partial=True)
        before, names = dict(BranchDetailsSerializer(self.branch).data), editable_names(serializer)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        changes = changed(before, serializer.data, names)
        if changes:
            record(request.user, "details", "changed", branch=self.branch, target=self.branch.name,
                   target_id=self.branch.pk, changes=changes)
        return Response(serializer.data)


class StaffAnnouncementViewSet(BranchContentViewSet):
    """General announcements on the branch's home page (owner's request, 2026-11-08)."""
    queryset = Announcement.objects.order_by("-is_pinned", "-starts_on", "-pk")
    serializer_class = AnnouncementStaffSerializer
    ordering_fields = ["starts_on", "title"]

    def perform_create(self, serializer):
        super().perform_create(serializer)
        post_for_notice(serializer.instance, self.request.user)
        queue_notice(serializer.instance)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        # A message still waiting goes with the notice's new words and days.
        queue_notice(serializer.instance)

    def perform_destroy(self, instance):
        pk = instance.pk
        super().perform_destroy(instance)
        forget_item("notice", pk)
        forget_notice(pk)
