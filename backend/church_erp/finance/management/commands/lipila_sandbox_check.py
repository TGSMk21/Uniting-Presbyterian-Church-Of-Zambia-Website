"""Try the giving code against Lipila's sandbox (docs/design/GIVING.md, "Before release").

    python manage.py lipila_sandbox_check --phone 0971234567 --branch chilanga [--payout-to 0971234567]

It refuses to run against anything but the sandbox, so it can never move real
money. It checks the key, asks about a reference Lipila has never seen, starts a
K1 gift through the same code the app uses and follows it until Lipila answers
(by status checks, so no public webhook address is needed), and with
--payout-to sends a K1 payout and follows that too. Keys are never printed, and
phone numbers are printed partly hidden.
"""
import time
import uuid
from decimal import Decimal
from urllib.parse import urlparse

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from church_erp.core.models import Branch
from church_erp.finance import giving, lipila
from church_erp.finance.models import GivingRecord as Gift

SANDBOX_HOSTS = {"api.lipila.dev"}
FINAL = {Gift.RECEIVED, Gift.FAILED, Gift.HELD, Gift.VOID}


def masked(phone):
    return f"{phone[:5]}•••{phone[-4:]}" if len(phone) >= 10 else "•••"


class Command(BaseCommand):
    help = "Try a K1 gift (and optionally a K1 payout) against Lipila's sandbox."

    def add_arguments(self, parser):
        parser.add_argument("--phone", required=True, help="The Mobile Money number to collect K1 from.")
        parser.add_argument("--branch", required=True, help="The slug of the branch the test gift is for.")
        parser.add_argument("--payout-to", default="", help="Also send a K1 payout to this number.")
        parser.add_argument("--wait", type=int, default=180, help="Seconds to wait for each answer.")
        parser.add_argument("--every", type=float, default=5, help="Seconds between status checks.")

    def handle(self, *args, **options):
        host = urlparse(settings.LIPILA_BASE_URL).hostname or ""
        if host not in SANDBOX_HOSTS:
            raise CommandError(f"This only runs against Lipila's sandbox, not {host or 'an unset address'}.")
        if not lipila.is_configured():
            raise CommandError("LIPILA_API_KEY isn't set.")
        phone = giving.normalise_phone(options["phone"])
        if not phone:
            raise CommandError("Enter a Zambian Mobile Money number, such as 0971234567.")
        branch = Branch.objects.filter(slug=options["branch"]).first()
        if branch is None:
            raise CommandError(f"No branch called {options['branch']}.")
        payout_to = ""
        if options["payout_to"]:
            payout_to = giving.normalise_phone(options["payout_to"])
            if not payout_to:
                raise CommandError("The payout number isn't a Zambian Mobile Money number.")

        self.results = []
        self.check_key()
        self.check_unknown_reference()
        self.check_gift(branch, phone, options["wait"], options["every"])
        if payout_to:
            self.check_payout(payout_to, options["wait"], options["every"])

        passed = sum(1 for ok in self.results if ok)
        self.stdout.write(f"\n{passed}/{len(self.results)} checks passed")
        if passed != len(self.results):
            raise CommandError("Some sandbox checks did not pass.")

    def report(self, name, ok, detail=""):
        self.results.append(ok)
        line = f"{'PASS' if ok else 'FAIL'} {name}" + (f": {detail}" if detail else "")
        self.stdout.write(self.style.SUCCESS(line) if ok else self.style.ERROR(line))

    def check_key(self):
        try:
            amount = lipila.balance()
        except lipila.LipilaRefused as error:
            self.report("the key is accepted", False, f"refused ({error.status_code}) {error}")
        except lipila.LipilaError as error:
            self.report("the key is accepted", False, f"no clear answer: {error}")
        else:
            self.report("the key is accepted", True, f"sandbox balance K{amount:,.2f}")

    def check_unknown_reference(self):
        reference = f"UPCZ-G-NEVER{uuid.uuid4().hex[:8].upper()}"
        try:
            data = lipila.collection_status(reference)
        except lipila.LipilaNotFound:
            self.report("a reference Lipila never saw is reported as unknown", True, "404")
            return
        except lipila.LipilaError as error:
            self.report("a reference Lipila never saw is reported as unknown", False, f"{error.status_code} {error}")
            return
        status = str(data.get("status", ""))
        ok = status.lower() not in (giving.SUCCESS,)
        self.report("a reference Lipila never saw is not reported as paid", ok, f"status {status or 'empty'}")

    def check_gift(self, branch, phone, wait, every):
        gift, _ = giving.start_gift(
            branch=branch, giving_type="offering", amount=Decimal("1"), phone=phone,
            client_key=uuid.uuid4().hex, name="Sandbox check", give_again=True,
        )
        gift = giving.send_collection(gift, callback_url=settings.LIPILA_CALLBACK_URL)
        accepted = gift.collection_sent_at is not None and gift.status != Gift.FAILED
        self.report("Lipila accepts a K1 gift", accepted,
                    f"{gift.reference_number} from {masked(phone)}, status {gift.status}"
                    + (f", Lipila said: {gift.gateway_message}" if gift.gateway_message else ""))
        if not accepted:
            return
        self.stdout.write("  Approve or cancel the prompt on that phone if the sandbox sends one...")
        deadline = time.monotonic() + wait
        while gift.status not in FINAL and time.monotonic() < deadline:
            time.sleep(every)
            gift = giving.check_gift(Gift.objects.get(pk=gift.pk)) or gift
            gift.refresh_from_db()
        detail = f"{gift.status}; network {gift.network or 'not given'}; transaction {gift.external_id or 'none'}"
        if gift.gateway_message:
            detail += f"; Lipila said: {gift.gateway_message}"
        self.report("Lipila answers about the gift", gift.status in FINAL, detail)
        if gift.status == Gift.RECEIVED:
            self.report("a received gift has the network's transaction ID", bool(gift.external_id))

    def check_payout(self, phone, wait, every):
        reference = f"UPCZ-PV-sandbox-{uuid.uuid4().hex[:10]}"
        try:
            lipila.start_disbursement(reference=reference, amount=Decimal("1"), phone=phone, narration="UPCZ sandbox check")
        except lipila.LipilaError as error:
            self.report("a K1 payout is sent", False, f"{error.status_code} {error}")
            return
        self.report("a K1 payout is sent", True, f"{reference} to {masked(phone)}")
        deadline = time.monotonic() + wait
        status = ""
        while time.monotonic() < deadline:
            time.sleep(every)
            try:
                status = str(lipila.disbursement_status(reference).get("status", ""))
            except lipila.LipilaNotFound:
                status = "not found yet"
            except lipila.LipilaError as error:
                status = f"no clear answer ({error.status_code})"
            if status.lower() in (giving.SUCCESS, giving.FAILURE):
                break
        self.report("Lipila answers about the payout", status.lower() in (giving.SUCCESS, giving.FAILURE), status or "no answer")
