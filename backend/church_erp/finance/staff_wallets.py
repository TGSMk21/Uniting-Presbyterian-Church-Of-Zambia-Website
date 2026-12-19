"""Branch wallets from the dashboard: superusers only, and every change needs a
fresh code from the superuser's authenticator app (docs/design/GIVING.md)."""
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.exceptions import PermissionDenied

from church_erp.accounts import two_factor
from church_erp.accounts.auth_views import IsStaff
from church_erp.core.changes import IsSuperuser, record
from church_erp.core.models import Branch

from .giving import normalise_phone
from .models import BranchWallet
from .payouts import WALLET_WAIT, money, tell

# Zambian prefixes after 260: Airtel 97/77/57, MTN 96/76/56, Zamtel 95/75/55.
NETWORK_BY_PREFIX = {"7": "airtel", "6": "mtn", "5": "zamtel"}


def network_for(number):
    return NETWORK_BY_PREFIX.get(number[4]) if len(number) == 12 else None


class WalletSerializer(serializers.ModelSerializer):
    branch = serializers.SlugRelatedField(slug_field="slug", queryset=Branch.objects.filter(is_active=True))
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    code = serializers.CharField(write_only=True, help_text="A code from the authenticator app")
    status = serializers.SerializerMethodField()

    class Meta:
        model = BranchWallet
        fields = [
            "id", "branch", "branch_name", "network", "number", "name_on_wallet", "daily_limit",
            "payouts_paused", "version", "changed_at", "usable_from", "verified_at", "status", "code",
        ]
        read_only_fields = ["network", "version", "changed_at", "usable_from", "verified_at"]
        extra_kwargs = {"daily_limit": {"required": False}}

    def get_status(self, wallet):
        if wallet.payouts_paused:
            return "Payouts paused"
        if wallet.verified_at is None:
            return "Waiting for the K1 check"
        if wallet.usable_from > timezone.now():
            return f"Payouts start {timezone.localtime(wallet.usable_from):%d %b %Y %H:%M}"
        return "In use"

    def validate_branch(self, branch):
        if self.instance is not None and branch != self.instance.branch:
            raise serializers.ValidationError("A wallet stays with its branch.")
        if self.instance is None and BranchWallet.objects.filter(branch=branch).exists():
            raise serializers.ValidationError("This branch already has a wallet. Change that one instead.")
        return branch

    def validate_number(self, value):
        number = normalise_phone(value)
        if not number or network_for(number) is None:
            raise serializers.ValidationError("Enter an Airtel, MTN or Zamtel number, such as 0971234567.")
        return number

    def validate_name_on_wallet(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter the name the wallet is registered in.")
        return value.strip()

    def validate_daily_limit(self, value):
        if value < Decimal("10") or value > Decimal("1000000"):
            raise serializers.ValidationError("Set a daily limit from K10 to K1,000,000.")
        return value

    def validate(self, attrs):
        # Checked last, so a mistake elsewhere in the form doesn't use up the code.
        user = self.context["request"].user
        if not two_factor.has_app(user):
            raise PermissionDenied("Wallet changes need a code from the authenticator app. Set it up on the "
                                   "Two-step login page, then try again.")
        if two_factor.must_wait(user, attrs.get("code", "")):
            raise serializers.ValidationError({"code": [two_factor.WAIT_MESSAGE]})
        if not two_factor.verify_code(user, attrs.get("code", "")):
            raise serializers.ValidationError({"code": ["That code isn't right."]})
        return attrs


class StaffWalletViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "head", "options"]
    serializer_class = WalletSerializer
    permission_classes = [IsStaff, IsSuperuser]
    queryset = BranchWallet.objects.select_related("branch").order_by("branch__name")

    def perform_create(self, serializer):
        now = timezone.now()
        data = serializer.validated_data
        data.pop("code")
        wallet = serializer.save(
            network=network_for(data["number"]),
            daily_limit=data.get("daily_limit", Decimal(str(settings.GIVING_DAILY_LIMIT))),
            changed_at=now, changed_by=self.request.user, usable_from=now + WALLET_WAIT,
        )
        record(self.request.user, "giving-wallets", "added", branch=wallet.branch,
               target=wallet.branch.name, target_id=wallet.pk, changes=["number", "name_on_wallet", "daily_limit"])
        tell(wallet.branch, f"{wallet.branch.name}: a giving wallet was added ({wallet.number}, "
                            f"{wallet.name_on_wallet}) by {self.request.user.get_username()}. "
                            "It gets a K1 check, and payouts start after 24 hours.")

    def perform_update(self, serializer):
        data = serializer.validated_data
        data.pop("code")
        with transaction.atomic():
            wallet = BranchWallet.objects.select_for_update().get(pk=serializer.instance.pk)
            before = {name: getattr(wallet, name) for name in ("number", "name_on_wallet", "daily_limit", "payouts_paused")}
            changed = sorted(name for name, value in data.items() if before.get(name) != value)
            extra = {}
            if "number" in changed:
                now = timezone.now()
                extra = dict(
                    network=network_for(data["number"]), version=wallet.version + 1, changed_at=now,
                    usable_from=now + WALLET_WAIT, verified_at=None,
                )
            serializer.instance = wallet
            wallet = serializer.save(changed_by=self.request.user, **extra)
        if not changed:
            return
        record(self.request.user, "giving-wallets", "changed", branch=wallet.branch,
               target=wallet.branch.name, target_id=wallet.pk, changes=changed)
        what = []
        if "number" in changed:
            what.append(f"the number changed from {before['number']} to {wallet.number}; "
                        "it gets a K1 check, and payouts wait 24 hours")
        if "name_on_wallet" in changed:
            what.append(f"the name is now {wallet.name_on_wallet}")
        if "daily_limit" in changed:
            what.append(f"the daily limit is now {money(wallet.daily_limit)}")
        if "payouts_paused" in changed:
            what.append("payouts are paused" if wallet.payouts_paused else "payouts are running again")
        tell(wallet.branch, f"{wallet.branch.name}'s giving wallet was changed by "
                            f"{self.request.user.get_username()}: " + "; ".join(what) + ".")
