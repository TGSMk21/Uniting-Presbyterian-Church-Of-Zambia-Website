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
    collection_sent_at = models.DateTimeField(null=True, blank=True)
    status_checked_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)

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
