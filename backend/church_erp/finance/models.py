from django.db import models
from church_erp.core.models import Branch
from church_erp.accounts.models import User


class GivingRecord(models.Model):
    """One gift: entered by staff (cash, bank) or given through the app with
    Mobile Money and collected by Lipila (docs/design/GIVING.md)."""

    PENDING = 'pending'
    RECEIVED = 'received'
    FAILED = 'failed'
    NO_ANSWER = 'no_answer'
    HELD = 'held'
    VOID = 'void'
    STATUS_CHOICES = [
        (PENDING, 'Waiting for the payer'),
        (RECEIVED, 'Received'),
        (FAILED, 'Failed'),
        (NO_ANSWER, 'No answer'),
        (HELD, 'Held for checking'),
        (VOID, 'Voided'),
    ]

    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name='giving_records')
    member_name = models.CharField(max_length=200, blank=True, help_text="Optional: anonymous giving is allowed")
    member_phone = models.CharField(max_length=20, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2, help_text="The gift itself, without the fee")
    currency = models.CharField(max_length=3, default='ZMW')
    giving_type = models.CharField(max_length=20, choices=[
        ('tithe', 'Tithe'), ('offering', 'Offering'), ('project', 'Project-specific')
    ])
    project = models.ForeignKey(
        'content.Project', on_delete=models.PROTECT, null=True, blank=True, related_name='gifts',
    )
    payment_method = models.CharField(max_length=20, choices=[
        ('momo', 'Mobile Money'), ('bank', 'Bank Transfer'), ('cash', 'Cash')
    ])
    # For app gifts this is also the reference Lipila knows the gift by.
    reference_number = models.CharField(max_length=100, unique=True)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(
        User, on_delete=models.PROTECT, null=True, blank=True, related_name='recorded_givings',
        help_text="Empty for gifts given through the app",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=20, default=RECEIVED, choices=STATUS_CHOICES)

    # App gifts only.
    source = models.CharField(max_length=10, default='staff', choices=[('staff', 'Entered by staff'), ('app', 'The app')])
    client_key = models.CharField(
        max_length=64, unique=True, null=True, blank=True,
        help_text="The app's key for this gift attempt, so a repeated request never starts a second gift",
    )
    receipt_token = models.CharField(max_length=64, unique=True, null=True, blank=True)
    fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_charged = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    network = models.CharField(max_length=30, blank=True, help_text="As Lipila reports it, such as AirtelMoney")
    external_id = models.CharField(max_length=100, blank=True, help_text="The network's transaction ID")
    gateway_message = models.CharField(max_length=300, blank=True)
    hold_reason = models.CharField(max_length=300, blank=True)
    void_reason = models.CharField(max_length=300, blank=True)
    collection_sent_at = models.DateTimeField(null=True, blank=True)
    status_checked_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    payout = models.ForeignKey(
        'finance.Payout', on_delete=models.PROTECT, null=True, blank=True, related_name='gifts',
        help_text="The daily payout that sent this gift to the branch's wallet",
    )

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['source', 'status'])]

    def __str__(self):
        return f"{self.giving_type}: {self.amount} {self.currency} ({self.reference_number})"


class LipilaWebhookEvent(models.Model):
    """Every webhook Lipila sent, once. `webhook_id` stays the same when Lipila
    sends one again, so a repeat is acknowledged and never applied twice."""

    webhook_id = models.CharField(max_length=100, unique=True)
    reference = models.CharField(max_length=100, blank=True, db_index=True)
    status = models.CharField(max_length=30, blank=True)
    payload = models.JSONField()
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-received_at']

    def __str__(self):
        return f"{self.reference} {self.status} ({self.webhook_id})"


NETWORKS = [('airtel', 'Airtel Money'), ('mtn', 'MTN MoMo'), ('zamtel', 'Zamtel Kwacha')]


class BranchWallet(models.Model):
    """The Mobile Money wallet a branch's app gifts are paid out to.

    Only a superuser can set it, with a fresh two-step code. A new or changed
    number waits WALLET_WAIT before any payout uses it, and must first receive
    a K1 check payout (docs/design/GIVING.md, "Branch wallets")."""

    branch = models.OneToOneField(Branch, on_delete=models.PROTECT, related_name='giving_wallet')
    network = models.CharField(max_length=10, choices=NETWORKS)
    number = models.CharField(max_length=12, help_text="260 and nine digits")
    name_on_wallet = models.CharField(max_length=200)
    daily_limit = models.DecimalField(max_digits=12, decimal_places=2)
    payouts_paused = models.BooleanField(default=False)
    version = models.PositiveIntegerField(default=1, help_text="Goes up each time the number changes")
    changed_at = models.DateTimeField()
    changed_by = models.ForeignKey(User, on_delete=models.PROTECT, null=True, blank=True, related_name='+')
    usable_from = models.DateTimeField(help_text="Payouts wait until then after a change")
    verified_at = models.DateTimeField(null=True, blank=True, help_text="When the K1 check payout arrived")

    def __str__(self):
        return f"{self.branch}: {self.get_network_display()} {self.number}"


class Payout(models.Model):
    """Money sent from the church's Lipila wallet to a branch's wallet: the
    daily payout of its gifts, or the K1 check of a new number."""

    DAILY = 'daily'
    CHECK = 'check'
    WAITING = 'waiting'
    SENT = 'sent'
    PAID = 'paid'
    FAILED = 'failed'
    HELD = 'held'
    STATUS_CHOICES = [
        (WAITING, 'About to be sent'),
        (SENT, 'Sent, waiting for Lipila'),
        (PAID, 'Paid'),
        (FAILED, 'Failed'),
        (HELD, 'Held for checking'),
    ]

    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name='giving_payouts')
    wallet = models.ForeignKey(BranchWallet, on_delete=models.PROTECT, related_name='payouts')
    kind = models.CharField(max_length=10, choices=[(DAILY, 'Daily payout'), (CHECK, 'K1 check of a new number')])
    for_date = models.DateField()
    reference = models.CharField(max_length=100, unique=True)
    account_number = models.CharField(max_length=12, help_text="The number it was sent to")
    wallet_version = models.PositiveIntegerField()
    gifts_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    amount = models.DecimalField(max_digits=12, decimal_places=2, help_text="What the branch receives")
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=WAITING)
    gateway_message = models.CharField(max_length=300, blank=True)
    external_id = models.CharField(max_length=100, blank=True)
    hold_reason = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    status_checked_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            # One daily payout per branch per day, whatever runs twice or overlaps.
            models.UniqueConstraint(
                fields=['branch', 'for_date'], condition=models.Q(kind='daily'), name='one_daily_payout_per_branch_per_day',
            ),
        ]

    def __str__(self):
        return f"{self.reference}: K{self.amount} ({self.status})"


class GivingSettings(models.Model):
    """Church-wide giving settings a superuser changes from the dashboard. One row."""

    payouts_on = models.BooleanField(
        default=True, help_text="Off stops every payout at once; GIVING_PAYOUTS_ENABLED must also be on",
    )
    changed_at = models.DateTimeField(null=True, blank=True)
    changed_by = models.ForeignKey(User, on_delete=models.PROTECT, null=True, blank=True, related_name='+')

    @classmethod
    def current(cls):
        return cls.objects.get_or_create(pk=1)[0]

    def __str__(self):
        return "Giving settings"
