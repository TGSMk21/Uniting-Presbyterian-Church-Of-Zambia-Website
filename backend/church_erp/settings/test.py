from .base import *

# Tests run against an in-memory SQLite database, never the real Postgres.
# pgvector's VectorField still creates its column here (SQLite accepts any
# column type), but vector similarity queries need Postgres and are not
# covered by this settings module.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# accounts/tests/test_two_factor.py turns this on where it's being tested.
REQUIRE_TWO_FACTOR = False

# Codes by email are off unless a test turns them on (accounts/tests/test_two_step_choices.py).
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
EMAIL_CODES_READY = False
OTP_EMAIL_SENDER = "UPCZ <sign-in@example.org>"
WEBAUTHN_ORIGINS = ["https://staff.example.org"]
WEBAUTHN_RP_ID = "staff.example.org"
