"""Two-step choices (T37): codes by email (the default), passkeys and the authenticator app."""
import logging
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from django_otp.plugins.otp_email.models import EmailDevice
from django_otp.plugins.otp_static.models import StaticToken
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

from church_erp.accounts import two_factor
from church_erp.accounts.models import Passkey, PasskeyChallenge, User
from church_erp.core.tests.helpers import make_branch

from .soft_passkey import SoftPasskey
from .test_two_factor import PASSWORD, SECRET, current_code, enable_two_factor

ADDRESS = "198.51.100.7"


def last_code():
    return mail.outbox[-1].subject.split()[0]


@override_settings(
    INTERNAL_API_SECRET=SECRET, REQUIRE_TWO_FACTOR=True, EMAIL_CODES_READY=True,
    OTP_TOTP_THROTTLE_FACTOR=0, OTP_EMAIL_THROTTLE_FACTOR=0,
)
class TwoStepTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.branch = make_branch("alpha")
        cls.manager = User.objects.create_user(
            "manager", password=PASSWORD, is_staff=True, branch=cls.branch, role="branch_admin",
            email="mary.banda@example.org", first_name="Mary", last_name="Banda",
        )
        cls.editor = User.objects.create_user(
            "editor", password=PASSWORD, is_staff=True, branch=cls.branch, role="content_editor",
            email="john@example.org",
        )

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def server_post(self, name, data=None, **kwargs):
        return self.client.post(
            reverse(name, kwargs=kwargs or None), data or {}, format="json",
            HTTP_X_INTERNAL_SECRET=SECRET, HTTP_X_CLIENT_ADDRESS=ADDRESS,
        )

    def login(self, username="manager"):
        return self.server_post("auth-login", {"username": username, "password": PASSWORD})

    def challenge(self, username="manager"):
        response = self.login(username)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIs(response.data["two_factor_required"], True)
        return response.data["challenge"]

    def email_code(self, challenge):
        return self.server_post("auth-login-email-code", {"challenge": challenge})

    def verify(self, challenge, code, method="email"):
        return self.server_post("auth-login-verify", {"challenge": challenge, "code": code, "method": method})

    def sign_in(self, user):
        """A dashboard session for this person, without going through two-step."""
        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
        return refresh

    def add_passkey(self, user, name="My phone"):
        self.sign_in(user)
        options = self.client.post(reverse("auth-two-step-passkey-options"), format="json")
        self.assertEqual(options.status_code, 200, options.content)
        passkey = SoftPasskey()
        response = self.client.post(
            reverse("auth-two-step-passkeys"),
            {"credential": passkey.create(options.data["options"]), "name": name}, format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.client.credentials()
        return passkey, response


class EmailIsTheDefaultTests(TwoStepTestCase):
    def test_a_role_that_needs_two_step_gets_codes_by_email_without_setting_anything_up(self):
        response = self.login()
        self.assertEqual(response.data["methods"], ["email"])
        self.assertEqual(response.data["email_hint"], "m•••@example.org")
        self.assertIs(response.data["recovery_codes"], False)
        self.assertFalse(two_factor.must_set_up_two_factor(self.manager))

    def test_the_code_is_emailed_and_signs_in_once(self):
        challenge = self.challenge()
        sent = self.email_code(challenge)
        self.assertEqual(sent.status_code, 200, sent.content)
        self.assertEqual(sent.data["email_hint"], "m•••@example.org")
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["mary.banda@example.org"])
        code = last_code()
        self.assertRegex(code, r"^\d{6}$")
        self.assertIn(code, message.body)
        self.assertIn("10 minutes", message.body)
        self.assertNotIn("—", message.body + message.subject)
        response = self.verify(challenge, code)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn("access", response.data)
        self.assertEqual(self.verify(self.challenge(), code).status_code, 401)

    def test_a_wrong_code_counts_as_a_failure(self):
        challenge = self.challenge()
        self.email_code(challenge)
        wrong = "000000" if last_code() != "000000" else "111111"
        response = self.verify(challenge, wrong)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data["detail"], "That code isn't right.")

    @override_settings(OTP_EMAIL_THROTTLE_FACTOR=60)
    def test_straight_after_a_wrong_code_the_right_one_is_told_to_wait(self):
        challenge = self.challenge()
        self.email_code(challenge)
        code = last_code()
        self.verify(challenge, "000000" if code != "000000" else "111111")
        response = self.verify(challenge, code)
        self.assertEqual(response.status_code, 429)
        self.assertIs(response.data["wait"], True)
        self.assertEqual(response.data["detail"], "Too many wrong codes. Wait a few seconds, then try again.")
        # Waiting doesn't use up the code.
        EmailDevice.objects.filter(user=self.manager).update(throttling_failure_count=0)
        self.assertEqual(self.verify(challenge, code).status_code, 200)

    def test_an_emailed_code_is_not_taken_for_an_app_code(self):
        challenge = self.challenge()
        self.email_code(challenge)
        self.assertEqual(self.verify(challenge, last_code(), method="").status_code, 401)

    def test_an_old_code_stops_working(self):
        challenge = self.challenge()
        self.email_code(challenge)
        code = last_code()
        EmailDevice.objects.filter(user=self.manager).update(valid_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.verify(challenge, code).status_code, 401)

    def test_another_code_must_wait_a_moment(self):
        challenge = self.challenge()
        self.assertEqual(self.email_code(challenge).status_code, 200)
        again = self.email_code(challenge)
        self.assertEqual(again.status_code, 429)
        self.assertIn("less than a minute ago", again.data["detail"])
        self.assertEqual(len(mail.outbox), 1)

    def test_an_email_that_cannot_be_sent_says_so_and_never_logs_the_code(self):
        challenge = self.challenge()
        subjects = []

        def fail(subject, *args, **kwargs):
            subjects.append(subject)
            raise OSError("down")

        with patch("django_otp.plugins.otp_email.models.send_mail", side_effect=fail), \
                self.assertLogs("church_erp", level="WARNING") as logs:
            response = self.email_code(challenge)
        self.assertEqual(response.status_code, 503)
        self.assertIn("use another way", response.data["detail"])
        code = subjects[0].split()[0]
        self.assertFalse(any(code in line for line in logs.output))
        # Nothing was kept, so they can ask again straight away.
        self.assertEqual(self.email_code(challenge).status_code, 200)

    def test_a_bad_challenge_sends_nothing(self):
        self.assertEqual(self.email_code("not-a-challenge").status_code, 401)
        self.assertEqual(mail.outbox, [])

    @override_settings(EMAIL_CODES_READY=False)
    def test_without_email_the_role_must_set_something_up(self):
        self.assertTrue(two_factor.must_set_up_two_factor(self.manager))
        response = self.login()
        self.assertIn("access", response.data)

    def test_without_an_address_the_role_must_set_something_up(self):
        User.objects.filter(pk=self.manager.pk).update(email="")
        self.manager.refresh_from_db()
        self.assertTrue(two_factor.must_set_up_two_factor(self.manager))

    def test_other_roles_need_nothing_until_they_turn_it_on(self):
        response = self.login("editor")
        self.assertIn("access", response.data)
        self.assertEqual(mail.outbox, [])

    def test_the_email_step_is_only_offered_when_on(self):
        enable_two_factor(self.editor)
        challenge = self.challenge("editor")
        response = self.email_code(challenge)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(mail.outbox, [])


class TurnEmailOnAndOffTests(TwoStepTestCase):
    def test_another_role_can_turn_codes_by_email_on(self):
        old = self.sign_in(self.editor)
        response = self.client.post(reverse("auth-two-step-email"), {"on": True}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["methods"], ["email"])
        self.assertIn("access", response.data)
        # Turning two-step on ends the sessions that began without it.
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=old["jti"]).exists())
        self.assertEqual(self.login("editor").data["methods"], ["email"])

    def test_turning_it_off_needs_the_password(self):
        User.objects.filter(pk=self.editor.pk).update(email_codes=True)
        self.sign_in(self.editor)
        refused = self.client.post(reverse("auth-two-step-email"), {"on": False, "password": "wrong"}, format="json")
        self.assertEqual(refused.status_code, 400)
        response = self.client.post(reverse("auth-two-step-email"), {"on": False, "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["methods"], [])

    def test_roles_that_need_two_step_keep_email(self):
        self.sign_in(self.manager)
        response = self.client.post(reverse("auth-two-step-email"), {"on": False, "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["on"], ["Your role needs two-step login, so codes by email stay on."])

    def test_no_address_means_no_codes_by_email(self):
        User.objects.filter(pk=self.editor.pk).update(email="")
        self.editor.refresh_from_db()
        self.sign_in(self.editor)
        response = self.client.post(reverse("auth-two-step-email"), {"on": True}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("no email address", response.data["on"][0])

    @override_settings(EMAIL_CODES_READY=False)
    def test_codes_by_email_wait_for_the_server_to_send_email(self):
        self.sign_in(self.editor)
        response = self.client.post(reverse("auth-two-step-email"), {"on": True}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("can't be sent yet", response.data["on"][0])

    def test_a_test_code_can_be_sent(self):
        self.sign_in(self.manager)
        response = self.client.post(reverse("auth-two-step-email-test"), format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)


class ChooseWhatComesFirstTests(TwoStepTestCase):
    def test_the_status_lists_each_way(self):
        self.sign_in(self.manager)
        data = self.client.get(reverse("auth-two-step")).data
        self.assertEqual(data["methods"], ["email"])
        self.assertEqual(data["preferred"], "email")
        self.assertIs(data["required"], True)
        self.assertEqual(data["email"], {
            "address": "mary.banda@example.org", "ready": True, "on": True, "can_turn_off": False,
        })
        self.assertIs(data["app"], False)
        self.assertEqual(data["passkeys"], [])

    def test_the_chosen_way_comes_first(self):
        enable_two_factor(self.manager)
        self.assertEqual(self.login().data["methods"], ["email", "app"])
        self.sign_in(self.manager)
        response = self.client.patch(reverse("auth-two-step"), {"preferred": "app"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.client.credentials()
        self.assertEqual(self.login().data["methods"], ["app", "email"])

    def test_a_way_that_is_not_set_up_cannot_come_first(self):
        self.sign_in(self.manager)
        response = self.client.patch(reverse("auth-two-step"), {"preferred": "passkey"}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.patch(reverse("auth-two-step"), {"preferred": "sms"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_people_already_using_the_app_keep_it_first(self):
        from importlib import import_module

        from django.apps import apps
        enable_two_factor(self.manager)
        migration = import_module("church_erp.accounts.migrations.0007_two_step_choices")
        migration.keep_the_app_first(apps, None)
        self.manager.refresh_from_db()
        self.assertEqual(self.manager.two_step_method, "app")
        self.assertEqual(self.login().data["methods"], ["app", "email"])

    def test_an_app_code_still_signs_in(self):
        device = enable_two_factor(self.manager)
        response = self.verify(self.challenge(), current_code(device), method="")
        self.assertEqual(response.status_code, 200, response.content)

    def test_the_app_can_be_removed_with_the_password(self):
        enable_two_factor(self.manager, recovery_code="recoverycode1234")
        self.sign_in(self.manager)
        refused = self.client.post(reverse("auth-two-step-app-remove"), {"password": "wrong"}, format="json")
        self.assertEqual(refused.status_code, 400)
        response = self.client.post(reverse("auth-two-step-app-remove"), {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.data["app"], False)
        # Nothing left to recover; codes by email remain.
        self.assertFalse(StaticToken.objects.exists())
        self.assertEqual(response.data["methods"], ["email"])

    @override_settings(EMAIL_CODES_READY=False)
    def test_the_last_way_stays_for_roles_that_need_it(self):
        enable_two_factor(self.manager)
        self.sign_in(self.manager)
        response = self.client.post(reverse("auth-two-step-app-remove"), {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 409)
        self.assertTrue(two_factor.has_app(self.manager))


class PasskeyTests(TwoStepTestCase):
    def test_adding_a_passkey_gives_recovery_codes_the_first_time(self):
        _, first = self.add_passkey(self.manager)
        self.assertEqual(len(first.data["recovery_codes"]), 10)
        self.assertEqual(first.data["passkeys"][0]["name"], "My phone")
        self.assertEqual(first.data["methods"], ["email", "passkey"])
        _, second = self.add_passkey(self.manager, name="  Office   laptop  ")
        self.assertIsNone(second.data["recovery_codes"])
        self.assertEqual([p["name"] for p in second.data["passkeys"]], ["My phone", "Office laptop"])
        # Two-step was already on (codes by email), so no new tokens.
        self.assertNotIn("access", second.data)

    def test_only_the_public_key_is_kept(self):
        passkey, _ = self.add_passkey(self.manager)
        row = Passkey.objects.get(user=self.manager)
        self.assertEqual(bytes(row.credential_id), passkey.credential_id)
        self.assertEqual(row.transports, ["internal", "hybrid"])
        self.assertFalse(PasskeyChallenge.objects.exists())

    def test_signing_in_with_a_passkey(self):
        passkey, _ = self.add_passkey(self.manager)
        User.objects.filter(pk=self.manager.pk).update(two_step_method="passkey")
        challenge = self.challenge()
        self.assertEqual(self.login().data["methods"], ["passkey", "email"])
        options = self.server_post("auth-login-passkey-options", {"challenge": challenge})
        self.assertEqual(options.status_code, 200, options.content)
        self.assertEqual(options.data["options"]["rpId"], "staff.example.org")
        answer = passkey.get(options.data["options"])
        response = self.server_post("auth-login-passkey", {"challenge": challenge, "credential": answer})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn("access", response.data)
        row = Passkey.objects.get(user=self.manager)
        self.assertEqual(row.sign_count, 1)
        self.assertIsNotNone(row.last_used_at)
        # The same answer can't be used again.
        replay = self.server_post("auth-login-passkey", {"challenge": challenge, "credential": answer})
        self.assertEqual(replay.status_code, 401)

    def test_a_passkey_from_another_site_is_refused(self):
        passkey, _ = self.add_passkey(self.manager)
        challenge = self.challenge()
        options = self.server_post("auth-login-passkey-options", {"challenge": challenge})
        answer = passkey.get(options.data["options"], origin="https://evil.example.com")
        response = self.server_post("auth-login-passkey", {"challenge": challenge, "credential": answer})
        self.assertEqual(response.status_code, 401)
        self.assertIn("use another way", response.data["detail"])

    def test_someone_elses_passkey_is_refused(self):
        mine, _ = self.add_passkey(self.manager)
        User.objects.filter(pk=self.editor.pk).update(email_codes=True)
        self.add_passkey(self.editor)
        challenge = self.challenge("editor")
        options = self.server_post("auth-login-passkey-options", {"challenge": challenge})
        response = self.server_post("auth-login-passkey", {"challenge": challenge, "credential": mine.get(options.data["options"])})
        self.assertEqual(response.status_code, 401)

    def test_a_new_passkey_from_another_site_is_refused(self):
        self.sign_in(self.manager)
        options = self.client.post(reverse("auth-two-step-passkey-options"), format="json").data["options"]
        response = self.client.post(
            reverse("auth-two-step-passkeys"),
            {"credential": SoftPasskey().create(options, origin="https://evil.example.com"), "name": "x"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["detail"], "That passkey couldn't be added. Please try again.")
        self.assertFalse(Passkey.objects.exists())

    def test_a_passkey_answer_without_its_challenge_is_refused(self):
        self.sign_in(self.manager)
        options = self.client.post(reverse("auth-two-step-passkey-options"), format="json").data["options"]
        PasskeyChallenge.objects.all().delete()
        response = self.client.post(
            reverse("auth-two-step-passkeys"), {"credential": SoftPasskey().create(options)}, format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("took too long", response.data["detail"])

    def test_rubbish_is_refused(self):
        self.sign_in(self.manager)
        self.client.post(reverse("auth-two-step-passkey-options"), format="json")
        response = self.client.post(reverse("auth-two-step-passkeys"), {"credential": "nonsense"}, format="json")
        self.assertEqual(response.status_code, 400)
        challenge = self.challenge()
        response = self.server_post("auth-login-passkey", {"challenge": challenge, "credential": {"id": "x"}})
        self.assertEqual(response.status_code, 401)

    def test_no_passkey_options_without_a_passkey(self):
        response = self.server_post("auth-login-passkey-options", {"challenge": self.challenge()})
        self.assertEqual(response.status_code, 401)

    @override_settings(EMAIL_CODES_READY=False)
    def test_a_passkey_can_be_the_first_way_set_up(self):
        self.assertTrue(two_factor.must_set_up_two_factor(self.manager))
        old = self.sign_in(self.manager)
        # Allowed during set-up, like the app.
        self.assertEqual(self.client.get(reverse("auth-two-step")).status_code, 200)
        _, response = self.add_passkey(self.manager)
        self.assertIn("access", response.data)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=old["jti"]).exists())
        self.assertFalse(two_factor.must_set_up_two_factor(self.manager))

    def test_rename_and_remove(self):
        self.add_passkey(self.manager)
        row = Passkey.objects.get()
        self.sign_in(self.manager)
        url = reverse("auth-two-step-passkey", kwargs={"pk": row.pk})
        self.assertEqual(self.client.patch(url, {"name": "Church laptop"}, format="json").data["passkeys"][0]["name"], "Church laptop")
        self.assertEqual(self.client.delete(url, {"password": "wrong"}, format="json").status_code, 400)
        response = self.client.delete(url, {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["passkeys"], [])
        self.assertFalse(StaticToken.objects.exists())

    def test_someone_elses_passkey_cannot_be_removed(self):
        self.add_passkey(self.manager)
        row = Passkey.objects.get()
        self.sign_in(self.editor)
        url = reverse("auth-two-step-passkey", kwargs={"pk": row.pk})
        self.assertEqual(self.client.delete(url, {"password": PASSWORD}, format="json").status_code, 404)
        self.assertTrue(Passkey.objects.exists())

    def test_new_recovery_codes(self):
        self.add_passkey(self.manager)
        old = set(StaticToken.objects.values_list("token", flat=True))
        self.sign_in(self.manager)
        response = self.client.post(reverse("auth-two-step-recovery-codes"), {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["recovery_codes"]), 10)
        self.assertFalse(old & set(StaticToken.objects.values_list("token", flat=True)))

    def test_no_recovery_codes_with_only_email(self):
        self.sign_in(self.manager)
        response = self.client.post(reverse("auth-two-step-recovery-codes"), {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_a_reset_removes_every_way(self):
        self.add_passkey(self.manager)
        enable_two_factor(self.manager)
        self.challenge()
        two_factor.reset_two_factor(self.manager)
        self.assertFalse(Passkey.objects.exists())
        self.assertFalse(EmailDevice.objects.exists())
        self.manager.refresh_from_db()
        self.assertEqual(self.manager.two_step_method, "email")
        self.assertEqual(two_factor.methods(self.manager), ["email"])


@override_settings(REQUIRE_TWO_FACTOR=True, EMAIL_CODES_READY=True, OTP_EMAIL_THROTTLE_FACTOR=0)
class AdminEmailCodeTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.root = User.objects.create_superuser("root", password=PASSWORD, email="root@example.org")

    def test_the_admin_can_email_a_code_and_take_it(self):
        url = reverse("admin:login")
        response = self.client.post(url, {"username": "root", "password": PASSWORD, "send_email_code": "1"})
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "emailed a code to r•••@example.org")
        self.assertEqual(len(mail.outbox), 1)
        response = self.client.post(url, {"username": "root", "password": PASSWORD, "otp_token": last_code()})
        self.assertEqual(response.status_code, 302)
        self.assertEqual(self.client.get(reverse("admin:index")).status_code, 200)

    def test_the_admin_without_a_code_stays_out(self):
        response = self.client.post(reverse("admin:login"), {"username": "root", "password": PASSWORD})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(reverse("admin:index")).status_code, 302)


class QuietLogsTests(TwoStepTestCase):
    def test_sending_a_code_logs_nothing_with_the_code(self):
        challenge = self.challenge()
        logger = logging.getLogger("church_erp")
        with self.assertLogs(logger, level="DEBUG") as logs:
            logger.debug("start")
            self.email_code(challenge)
        code = last_code()
        self.assertFalse(any(code in line for line in logs.output))


class MoneyStillNeedsTheAppTests(TwoStepTestCase):
    def test_codes_by_email_dont_approve_money(self):
        from rest_framework.exceptions import PermissionDenied

        from church_erp.finance.staff_giving import require_code
        self.assertEqual(two_factor.methods(self.manager), ["email"])
        with self.assertRaises(PermissionDenied) as caught:
            require_code(self.manager, "123456")
        self.assertIn("authenticator app", str(caught.exception.detail))
        device = enable_two_factor(self.manager)
        require_code(self.manager, current_code(device))
