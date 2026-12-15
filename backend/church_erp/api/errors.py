"""Plain error messages for every API reply (T24).

Django REST framework's own messages ("You do not have permission to perform
this action.", "Request was throttled. Expected available in 37 seconds.",
"No GivingRecord matches the given query.") are vague or technical, and they
reach people through the website and the app. This handler swaps them for
short messages that say what happened and what to do. Messages our own code
wrote are left alone.

A crash gives a reference, such as E-7F3K2Q. The person sees only the
reference; the full details are logged under it, so support can find them.
"""
import logging
import math
import re
import secrets

from django.http import Http404, JsonResponse
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler
from rest_framework.views import set_rollback

logger = logging.getLogger("church_erp.errors")

SIGN_IN_AGAIN = "Please sign in again."
NO_ACCESS = "You don't have access to this. If you need it, ask your branch's administrator."
NOT_FOUND = "This couldn't be found. It may have been deleted or moved. Reload the page and try again."
OUT_OF_DATE = "This page is out of date. Reload it and try again. If it keeps happening, tell the church office."
UNREADABLE = "What was sent couldn't be read. Reload the page and try again. If it keeps happening, tell the church office."

# Reference letters: no 0/O or 1/I, which are easy to misread over the phone.
_LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
_STOCK_404 = re.compile(r"^(Not found\.|No \w+ matches the given query\.)$")
_STOCK_401 = {
    str(exceptions.NotAuthenticated.default_detail),
    str(exceptions.AuthenticationFailed.default_detail),
}
# The JWT library's own wording ("Given token not valid for any token type",
# "User is inactive"): technical, and no help to the person reading it.
_LIBRARY_401 = re.compile(r"token|authori[sz]ation|credentials|^User (not found|is inactive)", re.IGNORECASE)


def new_reference():
    return "E-" + "".join(secrets.choice(_LETTERS) for _ in range(6))


def crash_message(reference):
    return (f"Something went wrong on our side. Please try again in a few minutes. "
            f"If it keeps happening, tell the church office this reference: {reference}.")


def wait_message(seconds):
    if seconds is None:
        return "Too many tries in a short time. Wait a few minutes, then try again."
    seconds = max(1, math.ceil(seconds))
    if seconds < 90:
        return f"Too many tries in a short time. Wait {seconds} seconds, then try again."
    minutes = math.ceil(seconds / 60)
    return f"Too many tries in a short time. Wait {minutes} minutes, then try again."


def _text(detail):
    """The detail as one string, or None when it is a list or a dict.

    The JWT library wraps its message as {"detail": ..., "code": ...}."""
    if isinstance(detail, dict) and isinstance(detail.get("detail"), str):
        return str(detail["detail"])
    return str(detail) if isinstance(detail, str) else None


def plain_detail(exc):
    """The message to show for a DRF error, or None to keep the one our code wrote."""
    if isinstance(exc, exceptions.Throttled):
        return wait_message(exc.wait)
    if isinstance(exc, (exceptions.MethodNotAllowed, exceptions.NotAcceptable)):
        return OUT_OF_DATE
    if isinstance(exc, (exceptions.UnsupportedMediaType, exceptions.ParseError)):
        return UNREADABLE
    text = _text(exc.detail)
    if isinstance(exc, (exceptions.NotAuthenticated, exceptions.AuthenticationFailed)):
        # simplejwt's token errors are dicts naming token classes.
        return SIGN_IN_AGAIN if text is None or text in _STOCK_401 or _LIBRARY_401.search(text) else text
    if isinstance(exc, exceptions.PermissionDenied):
        return NO_ACCESS if text is None or text == str(exceptions.PermissionDenied.default_detail) else None
    if isinstance(exc, exceptions.NotFound):
        return NOT_FOUND if text is None or _STOCK_404.match(text) else None
    return None


def handle(exc, context):
    """REST_FRAMEWORK["EXCEPTION_HANDLER"]."""
    response = drf_handler(exc, context)
    if response is not None:
        # DRF turns Django's Http404 and PermissionDenied into its own first; do the same.
        if isinstance(exc, Http404):
            exc = exceptions.NotFound(*exc.args)
        elif isinstance(exc, DjangoPermissionDenied):
            exc = exceptions.PermissionDenied(*exc.args)
        if isinstance(exc, exceptions.APIException):
            detail = plain_detail(exc)
            if detail is not None:
                response.data = {"detail": detail}
        return response

    reference = new_reference()
    request = context.get("request")
    logger.exception("Error %s in %s %s", reference, getattr(request, "method", "?"), getattr(request, "path", "?"))
    set_rollback()
    return Response({"detail": crash_message(reference), "reference": reference},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR)


def _is_api(request):
    return request.path.startswith("/api/")


def not_found(request, exception=None):
    """handler404: a plain JSON reply for API addresses, Django's page otherwise."""
    if _is_api(request):
        return JsonResponse({"detail": NOT_FOUND}, status=404)
    from django.views.defaults import page_not_found
    return page_not_found(request, exception)


def server_error(request):
    """handler500, for crashes outside DRF's views."""
    if _is_api(request):
        reference = new_reference()
        logger.error("Error %s in %s %s (details above)", reference, request.method, request.path)
        return JsonResponse({"detail": crash_message(reference), "reference": reference}, status=500)
    from django.views.defaults import server_error as page
    return page(request)
