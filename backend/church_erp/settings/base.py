import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlparse

from celery.schedules import crontab
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent.parent

INSECURE_DEV_SECRET_KEY = "insecure-dev-key-change-in-production"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", INSECURE_DEV_SECRET_KEY)

DEBUG = os.environ.get("DJANGO_DEBUG", "False") == "True"

ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

INSTALLED_APPS = [
    "church_erp.core.admin_config.StaffAdminConfig",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "import_export",
    "axes",
    "django_otp",
    "django_otp.plugins.otp_totp",
    "django_otp.plugins.otp_static",
    "django_otp.plugins.otp_email",
    # Local
    "church_erp.core",
    "church_erp.accounts",
    "church_erp.content",
    "church_erp.media_library",
    "church_erp.ai_messages",
    "church_erp.finance",
    "church_erp.workspace",
    "church_erp.api",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django_otp.middleware.OTPMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "axes.middleware.AxesMiddleware",
]

ROOT_URLCONF = "church_erp.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "church_erp.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("DB_NAME", "church_erp"),
        "USER": os.environ.get("DB_USER", "postgres"),
        "PASSWORD": os.environ.get("DB_PASSWORD", ""),
        "HOST": os.environ.get("DB_HOST", "localhost"),
        "PORT": os.environ.get("DB_PORT", "5432"),
        "OPTIONS": {"sslmode": os.environ.get("DB_SSLMODE", "prefer")},
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Africa/Lusaka"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
# Media-library files are internal; production keeps them in a private
# bucket (settings/storage.py). Locally both live on disk.
PRIVATE_MEDIA_URL = "media-private/"
PRIVATE_MEDIA_ROOT = BASE_DIR / "media_private"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "private": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
        "OPTIONS": {"location": PRIVATE_MEDIA_ROOT, "base_url": f"/{PRIVATE_MEDIA_URL}"},
    },
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "accounts.User"
AUTHENTICATION_BACKENDS = [
    "axes.backends.AxesStandaloneBackend",
    "django.contrib.auth.backends.ModelBackend",
]

# --- Admin login ---
# Set DJANGO_ADMIN_PATH to keep bots from finding the login page at /admin/.
ADMIN_PATH = os.environ.get("DJANGO_ADMIN_PATH", "").strip().strip("/") or "admin"
# Locks a username (bots rotate addresses) or an address (bots try one password
# on many usernames). Anyone who knows a username can lock it for 15 minutes; a
# superuser can clear it sooner under Axes > Access attempts in the admin.
AXES_FAILURE_LIMIT = 10
AXES_COOLOFF_TIME = timedelta(minutes=15)
AXES_LOCKOUT_PARAMETERS = ["username", "ip_address"]
AXES_RESET_ON_SUCCESS = True
AXES_CLIENT_IP_CALLABLE = "church_erp.core.client_address.client_address"

# --- CORS ---
CORS_ALLOWED_ORIGINS = [
    os.environ.get("FRONTEND_URL", "http://localhost:3000"),
]

# The Android app (mobile/) runs in a WebView at these origins. They may only make
# public reads of /api/app/ and /api/branches/; see church_erp/api/cors.py.
APP_CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("APP_CORS_ORIGINS", "https://localhost,capacitor://localhost").split(",")
    if origin.strip()
]

# --- Two-step login ---
# Superusers and branch admins must use it; see accounts/two_factor.py and
# docs/tasks/T37-two-step-choices.md. A code by email is the default; an
# authenticator app and passkeys are the other ways.
REQUIRE_TWO_FACTOR = True
OTP_TOTP_ISSUER = "UPCZ Staff"
OTP_ADMIN_HIDE_SENSITIVE_DATA = True

# Email goes through Resend's HTTP API (church_erp/core/resend_email.py). Codes by
# email are offered only once both of these are set in Render.
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
DEFAULT_FROM_EMAIL = os.environ.get("EMAIL_FROM", "")
EMAIL_BACKEND = (
    "church_erp.core.resend_email.EmailBackend" if RESEND_API_KEY
    else "django.core.mail.backends.console.EmailBackend"
)
EMAIL_CODES_READY = bool(RESEND_API_KEY and DEFAULT_FROM_EMAIL)
OTP_EMAIL_SENDER = DEFAULT_FROM_EMAIL or None
OTP_EMAIL_TOKEN_VALIDITY = 10 * 60  # seconds
OTP_EMAIL_COOLDOWN_DURATION = 45  # seconds between codes
OTP_EMAIL_THROTTLE_FACTOR = 1
OTP_EMAIL_SUBJECT = "{token} is your UPCZ sign-in code"
OTP_EMAIL_BODY_TEMPLATE = (
    "Your code to sign in to the UPCZ staff dashboard is {{ token }}.\n\n"
    "It works once, for 10 minutes.\n\n"
    "If you didn't just try to sign in, someone may know your password. Change it on the "
    "dashboard and tell your branch's administrator.\n\n"
    "Uniting Presbyterian Church in Zambia\n"
)

# Passkeys belong to the website's address. Changing it (for example to a church
# domain) means everyone adds their passkeys again; codes by email and the app still work.
_SITE = (os.environ.get("FRONTEND_URL", "http://localhost:3000").split(",")[0]).strip().rstrip("/")
WEBAUTHN_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("WEBAUTHN_ORIGINS", _SITE).split(",")
    if origin.strip()
]
WEBAUTHN_RP_ID = os.environ.get("WEBAUTHN_RP_ID") or (urlparse(WEBAUTHN_ORIGINS[0]).hostname if WEBAUTHN_ORIGINS else "")
WEBAUTHN_RP_NAME = "UPCZ Staff"

# --- CSV export ---
# A cell starting with "=" could run as a formula when opened in a spreadsheet.
IMPORT_EXPORT_ESCAPE_FORMULAE_ON_EXPORT = True

# --- REST Framework ---
REST_FRAMEWORK = {
    # Plain messages in place of DRF's own, and a reference for crashes (T24).
    "EXCEPTION_HANDLER": "church_erp.api.errors.handle",
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "church_erp.accounts.authentication.StaffJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticatedOrReadOnly",
    ),
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "church_erp.api.throttling.PublicReadThrottle",
        "church_erp.api.throttling.StaffThrottle",
        "church_erp.api.throttling.WriteThrottle",
    ],
    # The website builds and refreshes its pages from a few shared Vercel
    # addresses, so "anon" must stay high enough for a full site build.
    "DEFAULT_THROTTLE_RATES": {
        "anon": "600/min",
        "user": "600/min",
        "write": "60/min",
        "login": "30/min",
        # Asking for access, and opening set-password links, per visitor (Task 7.2).
        "access_request": "5/hour",
        "password_link": "30/hour",
        # Starting a gift in the app, per device (docs/design/GIVING.md).
        "giving_start": "20/hour",
        # One-time passes from the website to the app, per staff member (STAFF-APP.md).
        "app_pass": "20/hour",
        # A phone registering for push notifications, or forgetting itself (T35). Generous: many
        # phones can share one mobile network address.
        "push_device": "300/hour",
    },
}

# --- Staff sign-in ---
# Shared with the website's server; sign-in stays off until it's set.
INTERNAL_API_SECRET = os.environ.get("INTERNAL_API_SECRET", "")
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    # Each use replaces it, so a session ends after 3 days without a visit.
    "REFRESH_TOKEN_LIFETIME": timedelta(days=3),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    # Changing a password ends the access tokens issued before it.
    "CHECK_REVOKE_TOKEN": True,
    "USER_AUTHENTICATION_RULE": "church_erp.accounts.authentication.is_active_staff",
}

# --- Celery ---
CELERY_BROKER_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
CELERY_RESULT_BACKEND = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = "Africa/Lusaka"
CELERY_BEAT_SCHEDULE = {
    # Tomorrow's daily message drafts, for staff to check (ai_messages/generation.py).
    "generate-daily-messages": {
        "task": "church_erp.ai_messages.tasks.generate_daily_messages",
        "schedule": crontab(hour=3, minute=17),
    },
    "sync-youtube-sermons": {
        "task": "church_erp.content.tasks.sync_youtube_sermons",
        "schedule": 300.0,  # every 5 minutes; ~2 quota units per branch per run
    },
}

# --- External APIs ---
YOUTUBE_API_KEY = os.environ.get("YOUTUBE_API_KEY", "")
# Shared secret for POST /api/tasks/sync-youtube/ (empty disables the endpoint)
SYNC_TOKEN = os.environ.get("SYNC_TOKEN", "")

# The website's own address, for links in posts made for Facebook and WhatsApp (T32).
# FRONTEND_URL may list several addresses; the first is the website's own.
SITE_URL = (os.environ.get("SITE_URL") or os.environ.get("FRONTEND_URL", "http://localhost:3000").split(",")[0]).strip().rstrip("/")

# Connecting a branch's YouTube channel by signing in with Google (docs/design/STAFF-APP.md, T30).
# The client ID and secret come from UPCZ's Google Cloud project and live in Render's settings
# only. Connecting stays closed until both are set.
GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")
GOOGLE_OAUTH_CLIENT_SECRET = os.environ.get("GOOGLE_OAUTH_CLIENT_SECRET", "")
# Where Google sends people back: the dashboard page that finishes connecting. It must be listed,
# exactly, as a redirect address in the Google Cloud project. FRONTEND_URL may list several
# addresses; the first is the website's own.
YOUTUBE_CONNECT_RETURN_URL = os.environ.get("YOUTUBE_CONNECT_RETURN_URL") or (
    os.environ.get("FRONTEND_URL", "http://localhost:3000").split(",")[0].strip().rstrip("/")
    + "/dashboard/youtube/connected"
)

# Posting to Facebook pages by themselves (docs/design/SOCIAL.md, stage 2, T34). The app ID and
# secret come from UPCZ's Meta app and live in Render's settings only. Connecting a page stays
# closed until both are set.
FACEBOOK_APP_ID = os.environ.get("FACEBOOK_APP_ID", "")
FACEBOOK_APP_SECRET = os.environ.get("FACEBOOK_APP_SECRET", "")
# The Graph API version UPCZ asks for. Meta keeps each version for about two years; change it
# here (or in Render) when Meta retires it.
FACEBOOK_GRAPH_VERSION = os.environ.get("FACEBOOK_GRAPH_VERSION", "v26.0")
# Where Facebook sends people back: the dashboard page that finishes connecting. It must be
# listed, exactly, as a valid OAuth redirect address in the Meta app.
FACEBOOK_CONNECT_RETURN_URL = os.environ.get("FACEBOOK_CONNECT_RETURN_URL") or (
    os.environ.get("FRONTEND_URL", "http://localhost:3000").split(",")[0].strip().rstrip("/")
    + "/dashboard/facebook/connected"
)
# Relay server for streaming native video to YouTube and Facebook at the same time from one phone
# (relay/README.md). Both stay empty until the relay VPS is set up; single-platform streaming works
# directly without them.
LIVE_RELAY_URL = os.environ.get("LIVE_RELAY_URL", "").strip().rstrip("/")
LIVE_RELAY_TOKEN = os.environ.get("LIVE_RELAY_TOKEN", "").strip()

# Push notifications to the app (docs/tasks/T35-push-notifications.md), through Firebase Cloud
# Messaging. The service account key (the whole JSON file from Firebase) lives in Render's settings
# only; nothing is sent until it is set.
FCM_SERVICE_ACCOUNT = os.environ.get("FCM_SERVICE_ACCOUNT", "")
# Sending straight after a save happens in a background thread; tests turn it off.
PUSH_SEND_IN_BACKGROUND = True

# --- Giving through the app with Lipila (docs/design/GIVING.md) ---
# The key and webhook secret live in Render's settings only. Giving stays
# closed until LIPILA_API_KEY is set; the sandbox is used until the owner
# says to go live (LIPILA_BASE_URL=https://blz.lipila.io).
LIPILA_API_KEY = os.environ.get("LIPILA_API_KEY", "")
LIPILA_WEBHOOK_SECRET = os.environ.get("LIPILA_WEBHOOK_SECRET", "")
LIPILA_BASE_URL = os.environ.get("LIPILA_BASE_URL", "https://api.lipila.dev")
# Where Lipila sends its webhooks; worked out from the request when empty.
LIPILA_CALLBACK_URL = os.environ.get("LIPILA_CALLBACK_URL", "")
# Added to each gift so the branch receives the whole gift: 0.025 is 2.5%.
LIPILA_COLLECTION_FEE_RATE = os.environ.get("LIPILA_COLLECTION_FEE_RATE", "0.025")
GIVING_PAYOUTS_ENABLED = os.environ.get("GIVING_PAYOUTS_ENABLED", "") == "1"
# What Lipila charges to send one payout, taken from the payout (0 until Lipila confirms).
LIPILA_PAYOUT_FEE = os.environ.get("LIPILA_PAYOUT_FEE", "0")
# A new wallet's daily limit, until a superuser changes it.
GIVING_DAILY_LIMIT = os.environ.get("GIVING_DAILY_LIMIT", "20000")
# Smaller sums wait for the next day, so fees don't eat a branch's gifts.
GIVING_MIN_PAYOUT = os.environ.get("GIVING_MIN_PAYOUT", "10")

# --- AI daily message drafts (AGENT_EXECUTION_PLAN.md, Phase 4) ---
# Google's Gemini API. Empty turns the drafts off. The free tier may use what it's
# sent to improve Google's products, so move to a paid tier (or another provider)
# before real sermons are added.
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
# Writes the drafts. "gemini-flash-latest" follows Google's current Flash model.
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-flash-latest")
# Changing this means every written sermon is read again (see ai_messages/embeddings.py).
GEMINI_EMBEDDING_MODEL = os.environ.get("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")

# --- Security ---
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
X_FRAME_OPTIONS = "DENY"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_BROWSER_XSS_FILTER = True
