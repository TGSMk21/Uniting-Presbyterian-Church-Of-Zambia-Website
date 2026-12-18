from django.contrib.auth.models import AbstractUser
from django.db import models

from church_erp.core.models import Branch


class User(AbstractUser):
    branch = models.ForeignKey(
        Branch, on_delete=models.SET_NULL, null=True,
        blank=True, related_name='staff'
    )
    role = models.CharField(max_length=20, choices=[
        ('super_admin', 'National Admin'),
        ('branch_admin', 'Branch Admin'),
        ('finance_admin', 'Finance Admin'),
        ('content_editor', 'Content Editor'),
        # Ministers' fellow office bearers: the shared workspace only, never the website (Task 8.1).
        ('elder', 'Elder / office bearer'),
    ], default='content_editor')
    # On the branch's media team: may go live on its YouTube channel from the app (T31). The
    # branch's minister may always; they (or a national admin) switch this on for others.
    may_go_live = models.BooleanField(
        default=False,
        help_text="May go live on their branch's YouTube channel from the UPCZ app.",
    )
    must_change_password = models.BooleanField(
        default=False,
        help_text="Ask this person to choose a new password when they next sign in to the dashboard.",
    )

    class Meta:
        verbose_name = "user"
        verbose_name_plural = "users"

    def __str__(self):
        return f"{self.get_full_name() or self.username} ({self.get_role_display()})"


class AccessRequest(models.Model):
    """Someone asking for a dashboard account (AGENT_EXECUTION_PLAN.md, Task 7.2).

    A request never makes an account by itself: a superuser (for ministers) or the
    branch's minister (for other staff) approves or turns it down."""
    KINDS = [('minister', 'Minister'), ('staff', 'Other staff')]
    STATUSES = [('waiting', 'Waiting'), ('approved', 'Approved'), ('turned_down', 'Turned down')]

    full_name = models.CharField(max_length=150)
    email = models.EmailField()
    phone = models.CharField(max_length=20)
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='access_requests')
    kind = models.CharField(max_length=10, choices=KINDS)
    note = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=STATUSES, default='waiting')
    reason = models.TextField(blank=True, help_text="Why it was turned down")
    decided_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    decided_at = models.DateTimeField(null=True, blank=True)
    account = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.full_name} ({self.get_kind_display()}, {self.branch.name})"


class PasswordLink(models.Model):
    """A single-use link for choosing a password, which lasts 72 hours (Task 7.2).

    Only a hash of the link's secret is kept, so the database can't be used to
    open it. Making a new link cancels that person's unused ones."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='password_links')
    token_hash = models.CharField(max_length=64, unique=True)
    made_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"Password link for {self.user}"


class AppPass(models.Model):
    """A one-time pass from the website to the app (docs/design/STAFF-APP.md).

    The website makes it for a signed-in staff member; the app swaps it once, within
    60 seconds, for an app session. It only works with the secret the app made for
    that sign-in (PKCE): the pass is bound to the secret's SHA-256, so a copied pass
    is useless. Only a hash of the pass is kept."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='app_passes')
    pass_hash = models.CharField(max_length=64, unique=True)
    challenge = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"App pass for {self.user}"


class AppSession(models.Model):
    """A staff member signed in to the app on one phone.

    The phone holds an opaque refresh secret, replaced at each use; only its hash is
    kept, with the one before it so a reused secret can be spotted and the session
    ended. A session lasts 30 days from its last use."""
    END_REASONS = [
        ('signed_out', 'Signed out on the phone'),
        ('ended', 'Ended on the dashboard'),
        ('reused', 'Ended because an old sign-in was used again'),
        ('account', 'Ended because the account changed'),
        ('password', 'Ended because the password or two-step login changed'),
    ]
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='app_sessions')
    device_name = models.CharField(max_length=80)
    refresh_hash = models.CharField(max_length=64, unique=True)
    previous_hash = models.CharField(max_length=64, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)
    end_reason = models.CharField(max_length=12, choices=END_REASONS, blank=True)

    class Meta:
        ordering = ['-last_used_at']

    def __str__(self):
        return f"{self.user} on {self.device_name}"
