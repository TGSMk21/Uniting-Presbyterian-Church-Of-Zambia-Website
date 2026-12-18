"""Members' phones are told when a daily message is published or an event is added (T35).

Signals, so every way of saving them is covered: the dashboard, the staff app and the admin.
A failure here never stops the save."""
import logging

from django.db.models.signals import post_save
from django.dispatch import receiver

from church_erp.ai_messages.models import DailyMessage

from .models import Activity

logger = logging.getLogger(__name__)


@receiver(post_save, sender=DailyMessage, dispatch_uid="push_daily_message")
def daily_message_saved(sender, instance, created, raw=False, **kwargs):
    if raw:
        return
    from . import push
    try:
        if instance.status == "published":
            push.queue_daily(instance)
        elif created and instance.status == "pending_review" and instance.ai_generated:
            push.queue_draft(instance)
    except Exception:  # noqa: BLE001 - a notification must never stop the save
        logger.exception("Couldn't queue the push notification for daily message %s.", instance.pk)


@receiver(post_save, sender=Activity, dispatch_uid="push_new_event")
def event_saved(sender, instance, created, raw=False, **kwargs):
    if raw or not created:
        return
    from . import push
    try:
        push.queue_event(instance)
    except Exception:  # noqa: BLE001 - a notification must never stop the save
        logger.exception("Couldn't queue the push notification for event %s.", instance.pk)
