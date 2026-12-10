from django.core.files.storage import default_storage
from rest_framework import serializers

from church_erp.content.image_sizes import srcset

from .models import Branch, Minister, ServiceTime


def _image_srcset(field, context):
    if not field or not field.name:
        return ""
    request = context.get("request")

    def url_for(name):
        url = default_storage.url(name)
        return request.build_absolute_uri(url) if request else url

    return srcset(field.name, url_for)


class ServiceTimeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceTime
        exclude = ('branch',)


class BranchSerializer(serializers.ModelSerializer):
    service_times = ServiceTimeSerializer(many=True, read_only=True)
    hero_image_srcset = serializers.SerializerMethodField()
    logo_srcset = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = '__all__'

    def get_hero_image_srcset(self, obj):
        return _image_srcset(obj.hero_image, self.context)

    def get_logo_srcset(self, obj):
        return _image_srcset(obj.logo, self.context)


class MinisterSerializer(serializers.ModelSerializer):
    photo_srcset = serializers.SerializerMethodField()

    class Meta:
        model = Minister
        fields = '__all__'

    def get_photo_srcset(self, obj):
        return _image_srcset(obj.photo, self.context)
