from django.apps import AppConfig


class ContentConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'church_erp.content'

    def ready(self):
        from . import push_signals  # noqa: F401
