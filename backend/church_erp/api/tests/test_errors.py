"""Every error reply is plain, says what to do, and never shows technical detail (T24)."""
import re

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from django.test import RequestFactory, SimpleTestCase, TestCase
from rest_framework import exceptions
from rest_framework.authentication import BaseAuthentication
from rest_framework.permissions import AllowAny
from rest_framework.test import APIRequestFactory
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken

from church_erp.api import errors

# Words and forms a person should never see in an error message.
TECHNICAL = re.compile(
    r"Traceback|Exception|Error:|errno|undefined|null|None\b|http \d|HTTP|status code|\b[45]\d\d\b|"
    r"matches the given query|token|JSON|Content-Type|throttled|serializer|[–—]|!",
)


def check_plain(test, text):
    test.assertIsInstance(text, str)
    test.assertFalse(TECHNICAL.search(text), f"technical words in: {text}")
    test.assertLessEqual(len(re.findall(r"[.?]( |$)", text)), 3, f"too long: {text}")


class Bearer(BaseAuthentication):
    """No one is signed in; the header makes DRF answer 401, as the real API does."""

    def authenticate(self, request):
        return None

    def authenticate_header(self, request):
        return "Bearer"


def raising(exc):
    class View(APIView):
        authentication_classes = [Bearer]
        permission_classes = [AllowAny]

        def get(self, request):
            raise exc

        def post(self, request):
            return Response(request.data)

    return View.as_view()


def reply(exc, method="get", **kwargs):
    factory = APIRequestFactory()
    request = getattr(factory, method)("/api/test/", **kwargs)
    return raising(exc)(request)


class BuiltInMessagesTests(SimpleTestCase):
    def test_each_built_in_message_is_replaced_with_a_plain_one(self):
        cases = [
            (exceptions.NotAuthenticated(), 401, errors.SIGN_IN_AGAIN),
            (exceptions.AuthenticationFailed(), 401, errors.SIGN_IN_AGAIN),
            (InvalidToken(), 401, errors.SIGN_IN_AGAIN),
            (InvalidToken({"detail": "Given token not valid for any token type", "code": "token_not_valid",
                           "messages": [{"token_class": "AccessToken"}]}), 401, errors.SIGN_IN_AGAIN),
            (exceptions.AuthenticationFailed("User is inactive"), 401, errors.SIGN_IN_AGAIN),
            (exceptions.PermissionDenied(), 403, errors.NO_ACCESS),
            (DjangoPermissionDenied(), 403, errors.NO_ACCESS),
            (exceptions.NotFound(), 404, errors.NOT_FOUND),
            (Http404("No GivingRecord matches the given query."), 404, errors.NOT_FOUND),
            (exceptions.MethodNotAllowed("PATCH"), 405, errors.OUT_OF_DATE),
            (exceptions.NotAcceptable(), 406, errors.OUT_OF_DATE),
            (exceptions.UnsupportedMediaType("text/plain"), 415, errors.UNREADABLE),
            (exceptions.ParseError("JSON parse error - Expecting value: line 1 column 1"), 400, errors.UNREADABLE),
        ]
        for exc, code, message in cases:
            with self.subTest(type(exc).__name__):
                response = reply(exc)
                self.assertEqual(response.status_code, code)
                self.assertEqual(response.data, {"detail": message})
                check_plain(self, message)

    def test_a_body_that_isnt_json_gets_the_plain_message(self):
        response = reply(None, method="post", data="{not json", content_type="application/json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data, {"detail": errors.UNREADABLE})

    def test_messages_our_code_wrote_are_kept(self):
        for exc in (exceptions.PermissionDenied("Giving is for each branch's finance admin and superusers."),
                    exceptions.NotFound("This meeting couldn't be found."),
                    InvalidToken("Please sign in again.")):
            with self.subTest(str(exc.detail)):
                expected = exc.detail["detail"] if isinstance(exc.detail, dict) else exc.detail
                self.assertEqual(reply(exc).data["detail"], str(expected))

    def test_too_many_tries_says_how_long_to_wait(self):
        self.assertEqual(reply(exceptions.Throttled(wait=36.2)).data["detail"],
                         "Too many tries in a short time. Wait 37 seconds, then try again.")
        self.assertEqual(reply(exceptions.Throttled(wait=600)).data["detail"],
                         "Too many tries in a short time. Wait 10 minutes, then try again.")
        self.assertEqual(reply(exceptions.Throttled(detail="Too many attempts.")).data["detail"],
                         "Too many tries in a short time. Wait a few minutes, then try again.")
        response = reply(exceptions.Throttled(wait=5))
        self.assertEqual(response["Retry-After"], "5")
        check_plain(self, response.data["detail"])

    def test_field_messages_are_left_for_the_form(self):
        response = reply(exceptions.ValidationError({"title": ["Please give the meeting a name."]}))
        self.assertEqual(response.data, {"title": ["Please give the meeting a name."]})


class CrashTests(SimpleTestCase):
    def test_a_crash_gives_a_reference_and_no_detail(self):
        with self.assertLogs("church_erp.errors", "ERROR") as logged:
            response = reply(ZeroDivisionError("division by zero in secret_module.py"))
        self.assertEqual(response.status_code, 500)
        reference = response.data["reference"]
        self.assertRegex(reference, r"^E-[2-9A-HJ-NP-Z]{6}$")
        self.assertIn(reference, response.data["detail"])
        self.assertIn("church office", response.data["detail"])
        self.assertNotIn("secret_module", response.data["detail"])
        check_plain(self, response.data["detail"])
        # The full details are in the log, under the same reference.
        self.assertIn(reference, logged.output[0])
        self.assertIn("ZeroDivisionError", logged.output[0])

    def test_each_crash_gets_its_own_reference(self):
        with self.assertLogs("church_erp.errors", "ERROR"):
            first = reply(RuntimeError()).data["reference"]
            second = reply(RuntimeError()).data["reference"]
        self.assertNotEqual(first, second)

    def test_a_crash_outside_the_api_views_is_plain_json_for_api_addresses(self):
        request = RequestFactory().get("/api/tasks/giving-check/")
        with self.assertLogs("church_erp.errors", "ERROR"):
            response = errors.server_error(request)
        self.assertEqual(response.status_code, 500)
        self.assertIn(b"E-", response.content)
        self.assertNotIn(b"<html", response.content.lower())


class UnknownAddressTests(TestCase):
    def test_an_unknown_api_address_gets_a_plain_json_reply(self):
        response = self.client.get("/api/no-such-thing/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json(), {"detail": errors.NOT_FOUND})


# --- Every message written in the code ---------------------------------------

import ast  # noqa: E402
from pathlib import Path  # noqa: E402

PACKAGE = Path(__file__).resolve().parents[2]
RAISES = re.compile(r"(Error|Denied|NotFound|Refused|Throttled|Invalid\w*)$")
# Replies read by machines, not people: Lipila's webhook, the scheduled tasks,
# and an internal check that never leaves the server.
FOR_MACHINES = {
    "Signature not accepted", "The body is not JSON", "The body is not a JSON object",
    "The backup failed; see the server's logs.", "A gift was linked to another payout at the same moment",
}


def written_messages():
    """(file, line, text) for each error message in the code, f-string gaps as {x}."""
    def text(node):
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            return node.value
        if isinstance(node, ast.JoinedStr):
            return "".join(part.value if isinstance(part, ast.Constant) else "{x}" for part in node.values)
        return None

    for path in sorted(PACKAGE.rglob("*.py")):
        if {"tests", "migrations", "management"} & set(path.parts):
            continue
        for node in ast.walk(ast.parse(path.read_text())):
            found = []
            if isinstance(node, ast.Call):
                name = getattr(node.func, "id", None) or getattr(node.func, "attr", "")
                if RAISES.search(name or ""):
                    found += node.args[:1] + [k.value for k in node.keywords if k.arg in ("detail", "message")]
            elif isinstance(node, ast.Dict):
                found += [v for k, v in zip(node.keys, node.values)
                          if isinstance(k, ast.Constant) and k.value in ("detail", "error")]
            elif isinstance(node, ast.Assign) and any(getattr(t, "id", "") in ("default_detail", "message")
                                                      for t in node.targets):
                found.append(node.value)
            for value in found:
                message = text(value)
                if message and message not in FOR_MACHINES:
                    yield path.relative_to(PACKAGE), node.lineno, message


class WrittenMessagesTests(SimpleTestCase):
    def test_there_are_messages_to_check(self):
        self.assertGreater(len(list(written_messages())), 80)

    def test_every_message_is_plain_and_ends_as_a_sentence(self):
        for path, line, message in written_messages():
            with self.subTest(f"{path}:{line}"):
                self.assertFalse(TECHNICAL.search(message.replace("{x}", "")), f"technical words in: {message}")
                self.assertRegex(message, r"[.?]$", f"not a full sentence: {message}")
                self.assertNotRegex(message, r"\?\w+=|<slug>|\bslug\b|'\w+' list", f"internal detail in: {message}")
