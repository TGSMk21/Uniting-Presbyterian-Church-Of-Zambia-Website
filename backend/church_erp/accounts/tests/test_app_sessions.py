"""Staff sign-in for the app (docs/design/STAFF-APP.md)."""
import secrets
from datetime import timedelta

from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from church_erp.accounts.app_sessions import challenge_for, digest
from church_erp.accounts.models import AppPass, AppSession, User
from church_erp.core.tests.helpers import make_branch

SECRET = "test-internal-secret-0123456789"
PASSWORD = "correct-horse-battery"


def new_verifier():
    return secrets.token_urlsafe(48)


@override_settings(INTERNAL_API_SECRET=SECRET)
class AppSessionTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.branch = make_branch("alpha")
        cls.other_branch = make_branch("beta")
        cls.editor = User.objects.create_user(
            "editor", password=PASSWORD, is_staff=True, branch=cls.branch, role="content_editor",
            first_name="Mary", last_name="Banda",
        )
        cls.finance = User.objects.create_user(
            "treasurer", password=PASSWORD, is_staff=True, branch=cls.branch, role="finance_admin",
        )
        cls.boss = User.objects.create_superuser("boss", password=PASSWORD)

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    # --- helpers ---

    def website(self, user):
        """Headers of the website's server acting for a signed-in person."""
        access = str(RefreshToken.for_user(user).access_token)
        return {"HTTP_X_INTERNAL_SECRET": SECRET, "HTTP_AUTHORIZATION": f"Bearer {access}"}

    def make_pass(self, user, verifier):
        response = self.client.post(
            reverse("auth-app-pass"), {"challenge": challenge_for(verifier)}, format="json", **self.website(user)
        )
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["pass"]

    def swap(self, one_time, verifier, device="Samsung A15"):
        return self.client.post(
            reverse("app-staff-session"), {"pass": one_time, "verifier": verifier, "device": device}, format="json"
        )

    def sign_in(self, user=None):
        verifier = new_verifier()
        response = self.swap(self.make_pass(user or self.editor, verifier), verifier)
        self.assertEqual(response.status_code, 201, response.data)
        return response.data

    def as_app(self, access):
        return {"HTTP_AUTHORIZATION": f"Bearer {access}"}

    def me(self, access):
        return self.client.get(reverse("app-staff-me"), **self.as_app(access))

    def refresh(self, secret):
        return self.client.post(reverse("app-staff-refresh"), {"refresh": secret}, format="json")

    # --- the pass ---

    def test_says_whether_each_branch_has_its_youtube_channel_linked(self):
        self.branch.youtube_channel_id = "UC" + "a" * 22
        self.branch.save()
        tokens = self.sign_in()
        self.assertTrue(self.me(tokens["access"]).data["content_branches"][0]["youtube_linked"])

    def test_sign_in_and_see_who_you_are(self):
        tokens = self.sign_in()
        response = self.me(tokens["access"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["name"], "Mary Banda")
        self.assertEqual(response.data["branch"], {"slug": "alpha", "name": self.branch.name})
        self.assertEqual(response.data["content_branches"], [{"slug": "alpha", "name": self.branch.name, "youtube_linked": False}])
        session = AppSession.objects.get()
        self.assertEqual(session.device_name, "Samsung A15")
        # Only hashes are kept.
        self.assertEqual(session.refresh_hash, digest(tokens["refresh"]))
        self.assertFalse(AppPass.objects.filter(pass_hash=tokens["refresh"]).exists())

    def test_only_the_website_server_can_ask_for_a_pass(self):
        access = str(RefreshToken.for_user(self.editor).access_token)
        response = self.client.post(
            reverse("auth-app-pass"), {"challenge": challenge_for(new_verifier())}, format="json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )
        self.assertEqual(response.status_code, 404)

    def test_a_pass_needs_a_signed_in_staff_member(self):
        response = self.client.post(
            reverse("auth-app-pass"), {"challenge": challenge_for(new_verifier())}, format="json",
            HTTP_X_INTERNAL_SECRET=SECRET,
        )
        self.assertIn(response.status_code, (401, 403))

    def test_the_app_cannot_make_passes_for_itself(self):
        tokens = self.sign_in()
        response = self.client.post(
            reverse("auth-app-pass"), {"challenge": challenge_for(new_verifier())}, format="json",
            HTTP_X_INTERNAL_SECRET=SECRET, HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        )
        self.assertEqual(response.status_code, 403)

    def test_a_bad_challenge_is_refused(self):
        response = self.client.post(
            reverse("auth-app-pass"), {"challenge": "short"}, format="json", **self.website(self.editor)
        )
        self.assertEqual(response.status_code, 400)

    def test_a_copied_pass_without_the_apps_secret_is_useless(self):
        verifier = new_verifier()
        one_time = self.make_pass(self.editor, verifier)
        self.assertEqual(self.swap(one_time, new_verifier()).status_code, 401)
        # And the real app can't use it afterwards either: a pass is tried once.
        self.assertEqual(self.swap(one_time, verifier).status_code, 401)
        self.assertFalse(AppSession.objects.exists())

    def test_a_pass_works_once(self):
        verifier = new_verifier()
        one_time = self.make_pass(self.editor, verifier)
        self.assertEqual(self.swap(one_time, verifier).status_code, 201)
        self.assertEqual(self.swap(one_time, verifier).status_code, 401)
        self.assertEqual(AppSession.objects.count(), 1)

    def test_a_pass_lasts_a_minute(self):
        verifier = new_verifier()
        one_time = self.make_pass(self.editor, verifier)
        AppPass.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.swap(one_time, verifier).status_code, 401)

    def test_an_unknown_pass_is_refused(self):
        self.assertEqual(self.swap("made-up", new_verifier()).status_code, 401)

    def test_a_deactivated_account_cannot_swap_its_pass(self):
        verifier = new_verifier()
        one_time = self.make_pass(self.editor, verifier)
        User.objects.filter(pk=self.editor.pk).update(is_active=False)
        self.assertEqual(self.swap(one_time, verifier).status_code, 401)

    # --- refreshing ---

    def test_refresh_replaces_the_secret(self):
        tokens = self.sign_in()
        response = self.refresh(tokens["refresh"])
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.data["refresh"], tokens["refresh"])
        self.assertEqual(self.me(response.data["access"]).status_code, 200)

    def test_an_old_secret_used_again_ends_the_session(self):
        tokens = self.sign_in()
        newer = self.refresh(tokens["refresh"]).data
        self.assertEqual(self.refresh(tokens["refresh"]).status_code, 401)
        session = AppSession.objects.get()
        self.assertEqual(session.end_reason, "reused")
        # The newer secret and access token stop working too.
        self.assertEqual(self.refresh(newer["refresh"]).status_code, 401)
        self.assertEqual(self.me(newer["access"]).status_code, 401)

    def test_a_session_ends_after_30_days_unused(self):
        tokens = self.sign_in()
        AppSession.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.refresh(tokens["refresh"]).status_code, 401)
        self.assertEqual(self.me(tokens["access"]).status_code, 401)

    # --- ending ---

    def test_signing_out_ends_the_session_on_the_server(self):
        tokens = self.sign_in()
        response = self.client.post(reverse("app-staff-sign-out"), **self.as_app(tokens["access"]))
        self.assertEqual(response.status_code, 204)
        self.assertEqual(AppSession.objects.get().end_reason, "signed_out")
        self.assertEqual(self.me(tokens["access"]).status_code, 401)
        self.assertEqual(self.refresh(tokens["refresh"]).status_code, 401)

    def test_a_role_change_ends_the_session(self):
        tokens = self.sign_in()
        self.editor.role = "finance_admin"
        self.editor.save()
        self.assertEqual(AppSession.objects.get().end_reason, "account")
        self.assertEqual(self.me(tokens["access"]).status_code, 401)

    def test_a_branch_change_or_deactivation_ends_the_session(self):
        self.sign_in()
        self.editor.branch = self.other_branch
        self.editor.save()
        self.assertEqual(AppSession.objects.get().end_reason, "account")
        tokens = self.sign_in()
        self.editor.is_active = False
        self.editor.save()
        self.assertEqual(self.refresh(tokens["refresh"]).status_code, 401)

    def test_saving_without_an_access_change_keeps_the_session(self):
        tokens = self.sign_in()
        self.editor.first_name = "Maria"
        self.editor.save()
        self.assertEqual(self.me(tokens["access"]).status_code, 200)

    def test_a_password_change_ends_the_session(self):
        tokens = self.sign_in()
        from church_erp.accounts import two_factor
        two_factor.end_sessions(self.editor)
        self.assertEqual(AppSession.objects.get().end_reason, "password")
        self.assertEqual(self.refresh(tokens["refresh"]).status_code, 401)

    # --- the dashboard ---

    def test_the_dashboard_lists_and_ends_your_own_phones(self):
        tokens = self.sign_in()
        listed = self.client.get(reverse("auth-app-sessions"), **self.website(self.editor))
        self.assertEqual(listed.status_code, 200)
        self.assertEqual([row["device_name"] for row in listed.data], ["Samsung A15"])
        row = listed.data[0]["id"]
        ended = self.client.delete(reverse("auth-app-session-end", args=[row]), **self.website(self.editor))
        self.assertEqual(ended.status_code, 204)
        self.assertEqual(AppSession.objects.get().end_reason, "ended")
        self.assertEqual(self.me(tokens["access"]).status_code, 401)

    def test_others_phones_are_for_national_admins_only(self):
        self.sign_in()
        session = AppSession.objects.get()
        peek = self.client.get(reverse("auth-app-sessions") + f"?user={self.editor.pk}", **self.website(self.finance))
        self.assertEqual(peek.status_code, 404)
        end = self.client.delete(reverse("auth-app-session-end", args=[session.pk]), **self.website(self.finance))
        self.assertEqual(end.status_code, 404)
        boss = self.client.get(reverse("auth-app-sessions") + f"?user={self.editor.pk}", **self.website(self.boss))
        self.assertEqual(len(boss.data), 1)
        self.assertEqual(
            self.client.delete(reverse("auth-app-session-end", args=[session.pk]), **self.website(self.boss)).status_code,
            204,
        )

    # --- what the app can reach ---

    def test_app_tokens_reach_the_branchs_content(self):
        tokens = self.sign_in()
        response = self.client.get(f"/api/staff/{self.branch.slug}/announcements/", **self.as_app(tokens["access"]))
        self.assertEqual(response.status_code, 200)
        other = self.client.get(f"/api/staff/{self.other_branch.slug}/announcements/", **self.as_app(tokens["access"]))
        self.assertEqual(other.status_code, 403)

    def test_website_tokens_cannot_use_the_app_only_addresses(self):
        access = str(RefreshToken.for_user(self.editor).access_token)
        self.assertEqual(self.me(access).status_code, 403)

    def test_roles_without_content_see_no_branches(self):
        tokens = self.sign_in(self.finance)
        self.assertEqual(self.me(tokens["access"]).data["content_branches"], [])
        boss = self.sign_in(self.boss)
        self.assertEqual(len(self.me(boss["access"]).data["content_branches"]), 2)

    # --- posts for Facebook and WhatsApp (T33) ---

    def test_the_app_knows_whose_posts_each_person_looks_after(self):
        minister = User.objects.create_user("minister", password=PASSWORD, is_staff=True, branch=self.branch, role="branch_admin")
        national = User.objects.create_user("national", password=PASSWORD, is_staff=True, role="super_admin")
        expected = {
            self.editor: [{"slug": "alpha", "name": self.branch.name, "may_approve": False}],
            minister: [{"slug": "alpha", "name": self.branch.name, "may_approve": True}],
            national: [{"slug": "national", "name": "The national church", "may_approve": False}],
            self.finance: [],
        }
        for user, rows in expected.items():
            with self.subTest(user=user.username):
                self.assertEqual(self.me(self.sign_in(user)["access"]).data["post_branches"], rows)
        everything = self.me(self.sign_in(self.boss)["access"]).data["post_branches"]
        self.assertEqual([row["slug"] for row in everything], ["national", "alpha", "beta"])
        self.assertTrue(all(row["may_approve"] for row in everything))

    def test_app_tokens_write_and_mark_posts(self):
        minister = User.objects.create_user("minister", password=PASSWORD, is_staff=True, branch=self.branch, role="branch_admin")
        editor = self.as_app(self.sign_in()["access"])
        base = f"/api/staff/{self.branch.slug}/posts/"
        made = self.client.post(base, {"title": "Youth day", "whatsapp_text": "Come on Saturday."}, format="json", **editor)
        self.assertEqual(made.status_code, 201, made.data)
        post = made.data["id"]
        self.assertEqual(self.client.post(f"{base}{post}/submit/", **editor).data["status"], "waiting")
        self.assertEqual(self.client.post(f"{base}{post}/approve/", **editor).status_code, 403)
        boss = self.as_app(self.sign_in(minister)["access"])
        self.assertEqual(self.client.post(f"{base}{post}/approve/", **boss).data["stage"], "approved")
        went = self.client.post(f"{base}{post}/posted/", {"platform": "whatsapp"}, format="json", **editor)
        self.assertEqual(went.data["posted_whatsapp_by_name"], "Mary Banda")
        self.assertEqual(self.client.get(f"{base}?tab=posted", **editor).data["results"][0]["id"], post)
        other = self.client.get(f"/api/staff/{self.other_branch.slug}/posts/", **editor)
        self.assertEqual(other.status_code, 403)

    @override_settings(APP_CORS_ORIGINS=["https://localhost"])
    def test_the_apps_origin_may_send_to_the_sign_in_addresses_only(self):
        allowed = self.client.post(reverse("app-staff-refresh"), {"refresh": "x"}, format="json", HTTP_ORIGIN="https://localhost")
        self.assertEqual(allowed.headers.get("Access-Control-Allow-Origin"), "https://localhost")
        tokens = self.sign_in()
        staff_write = self.client.post(
            f"/api/staff/{self.branch.slug}/announcements/", {}, format="json",
            HTTP_ORIGIN="https://localhost", **self.as_app(tokens["access"]),
        )
        self.assertNotIn("Access-Control-Allow-Origin", staff_write.headers)
