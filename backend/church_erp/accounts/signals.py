from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from .models import User
from .roles import sync_role_group


@receiver(post_save, sender=User)
def keep_role_group_in_sync(sender, instance, raw=False, **kwargs):
    if not raw:  # skip fixture loading
        sync_role_group(instance)


# What decides what a person may do in the app. A change to any of these ends their
# app sessions, so the next sign-in starts with the new rules (docs/design/STAFF-APP.md).
ACCESS_FIELDS = ("role", "branch_id", "is_active", "is_staff", "is_superuser")


@receiver(pre_save, sender=User)
def end_app_sessions_on_access_change(sender, instance, raw=False, **kwargs):
    if raw or not instance.pk:
        return
    before = User.objects.filter(pk=instance.pk).values(*ACCESS_FIELDS).first()
    if before and any(before[field] != getattr(instance, field) for field in ACCESS_FIELDS):
        from .app_sessions import end_sessions
        end_sessions(instance, "account")
