from django.core.files.storage import default_storage
from rest_framework import serializers

from .image_sizes import srcset, thumb
from .models import Activity, Announcement, Hymn, Project, Sermon


class SermonSerializer(serializers.ModelSerializer):
    class Meta:
        model = Sermon
        exclude = ['is_hidden']


class PhotoSerializer(serializers.Serializer):
    """A project's or activity's photo: its id, full address, sizes and thumbnail."""
    id = serializers.IntegerField(read_only=True)
    url = serializers.ImageField(source='image', read_only=True)
    srcset = serializers.SerializerMethodField()
    thumb = serializers.SerializerMethodField()

    def _url(self, name):
        url = default_storage.url(name)
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def get_srcset(self, obj):
        if not obj.image or not obj.image.name:
            return ""
        return srcset(obj.image.name, self._url)

    def get_thumb(self, obj):
        if not obj.image or not obj.image.name:
            return ""
        return self._url(thumb(obj.image.name))


class ProjectSerializer(serializers.ModelSerializer):
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = '__all__'


class AnnouncementSerializer(serializers.ModelSerializer):
    """What the public sees of an announcement."""

    class Meta:
        model = Announcement
        fields = ['id', 'title', 'body', 'starts_on', 'ends_on', 'is_pinned']


class ActivitySerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    branch_slug = serializers.CharField(source='branch.slug', read_only=True)
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Activity
        fields = '__all__'



class HymnListSerializer(serializers.ModelSerializer):
    """Light row for the dashboard list; full verses come from the detail address."""
    verse_count = serializers.SerializerMethodField()
    has_chorus = serializers.SerializerMethodField()

    class Meta:
        model = Hymn
        fields = ["id", "collection", "number", "title", "verse_count", "has_chorus"]

    def get_verse_count(self, obj):
        return len(obj.verses or [])

    def get_has_chorus(self, obj):
        return bool((obj.chorus or "").strip())


class HymnSerializer(serializers.ModelSerializer):
    """One hymn, full text (the app downloads a whole collection for offline use)."""
    class Meta:
        model = Hymn
        fields = ["id", "collection", "number", "title", "verses", "chorus", "notes", "updated_at"]

    def validate_collection(self, value):
        valid = {choice for choice, _label in Hymn.COLLECTIONS}
        if value not in valid:
            raise serializers.ValidationError(f"Choose a hymn collection: {', '.join(sorted(valid))}.")
        return value

    def validate_number(self, value):
        if value < 1:
            raise serializers.ValidationError("The hymn number must be 1 or more.")
        return value

    def validate_title(self, value):
        if not value.strip():
            raise serializers.ValidationError("Give the hymn a title.")
        return value.strip()

    def validate_verses(self, value):
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise serializers.ValidationError("Each verse should be written out as text. Check the verses, then try again.")
        cleaned = []
        for verse in value:
            normalised = verse.replace("\r\n", "\n").replace("\r", "\n")
            lines = [line.rstrip(" \t") for line in normalised.split("\n")]
            text = "\n".join(lines).strip()
            if text:
                cleaned.append(text)
        return cleaned
