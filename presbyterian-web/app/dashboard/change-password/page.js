import Link from "next/link";
import PasswordForm from "@/components/DashboardComponents/password-form";
import { requireStaff } from "../session";

export default async function ChangePasswordPage() {
  const staff = await requireStaff({ allowTemporaryPassword: true });
  const required = staff.must_change_password;

  return (
    <main className="dash-center">
      <div className="dash-card">
        <h1 className="dash-title">{required ? "Choose a new password" : "Your account"}</h1>
        {!required && (
          <>
            <dl className="dash-details">
              <div><dt>Username</dt><dd>{staff.username}</dd></div>
              <div><dt>Role</dt><dd>{staff.is_superuser ? "Developer (superuser)" : staff.role_label}</dd></div>
              <div><dt>Branch</dt><dd>{staff.branch?.name || "All branches"}</dd></div>
              <div><dt>Two-step login</dt><dd>{staff.two_factor_enabled ? "On" : "Off"}</dd></div>
            </dl>
            {!staff.two_factor_enabled && (
              <p className="dash-text">
                <Link href="/dashboard/two-factor" className="dash-link" prefetch={false}>Turn on two-step login</Link>
              </p>
            )}
            <h2 className="dash-subheading dash-heading-spaced">Change your password</h2>
          </>
        )}
        <p className="dash-text">
          {required
            ? "You're using a temporary password. Choose your own before continuing."
            : "This will sign you out on your other devices."}
        </p>
        <PasswordForm />
        {!required && (
          <Link href="/dashboard" className="dash-back">
            Back to the dashboard
          </Link>
        )}
      </div>
    </main>
  );
}
