from django.urls import path

from .access_requests import PasswordLinkCheckView, PasswordLinkUseView
from .app_sessions import AppPassView, WebsiteAppSessionEndView, WebsiteAppSessionsView

from .auth_views import (
    LoginEmailCodeView, LoginPasskeyOptionsView, LoginPasskeyView, LoginVerifyView, LoginView,
    LogoutView, MeView, PasswordChangeView, RefreshView, TwoFactorConfirmView, TwoFactorSetupView,
    TwoStepAppRemoveView, TwoStepEmailTestView, TwoStepEmailView, TwoStepPasskeyOptionsView,
    TwoStepPasskeysView, TwoStepPasskeyView, TwoStepRecoveryCodesView, TwoStepView,
)

urlpatterns = [
    # The website hands the app a one-time pass, and lists and ends a person's phones.
    path('app-pass/', AppPassView.as_view(), name='auth-app-pass'),
    path('app-sessions/', WebsiteAppSessionsView.as_view(), name='auth-app-sessions'),
    path('app-sessions/<int:pk>/', WebsiteAppSessionEndView.as_view(), name='auth-app-session-end'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('login/verify/', LoginVerifyView.as_view(), name='auth-login-verify'),
    path('login/email-code/', LoginEmailCodeView.as_view(), name='auth-login-email-code'),
    path('login/passkey/options/', LoginPasskeyOptionsView.as_view(), name='auth-login-passkey-options'),
    path('login/passkey/', LoginPasskeyView.as_view(), name='auth-login-passkey'),
    path('refresh/', RefreshView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('password/change/', PasswordChangeView.as_view(), name='auth-password-change'),
    path('two-factor/setup/', TwoFactorSetupView.as_view(), name='auth-two-factor-setup'),
    path('two-factor/confirm/', TwoFactorConfirmView.as_view(), name='auth-two-factor-confirm'),
    # Two-step choices (T37).
    path('two-step/', TwoStepView.as_view(), name='auth-two-step'),
    path('two-step/email/', TwoStepEmailView.as_view(), name='auth-two-step-email'),
    path('two-step/email/test/', TwoStepEmailTestView.as_view(), name='auth-two-step-email-test'),
    path('two-step/app/remove/', TwoStepAppRemoveView.as_view(), name='auth-two-step-app-remove'),
    path('two-step/passkeys/options/', TwoStepPasskeyOptionsView.as_view(), name='auth-two-step-passkey-options'),
    path('two-step/passkeys/', TwoStepPasskeysView.as_view(), name='auth-two-step-passkeys'),
    path('two-step/passkeys/<int:pk>/', TwoStepPasskeyView.as_view(), name='auth-two-step-passkey'),
    path('two-step/recovery-codes/', TwoStepRecoveryCodesView.as_view(), name='auth-two-step-recovery-codes'),
    path('password-link/check/', PasswordLinkCheckView.as_view(), name='auth-password-link-check'),
    path('password-link/use/', PasswordLinkUseView.as_view(), name='auth-password-link-use'),
]
