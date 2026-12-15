from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path(f"{settings.ADMIN_PATH}/", admin.site.urls),
    path("api/", include("church_erp.api.urls")),
]

# Uploaded media in development only; production storage is Phase 3.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.PRIVATE_MEDIA_URL, document_root=settings.PRIVATE_MEDIA_ROOT)

# Plain JSON for API addresses; Django's own pages elsewhere (T24).
handler404 = "church_erp.api.errors.not_found"
handler500 = "church_erp.api.errors.server_error"
