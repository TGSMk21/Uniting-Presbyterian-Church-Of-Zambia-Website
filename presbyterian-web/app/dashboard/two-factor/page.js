import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import TwoStepSettings from "@/components/DashboardComponents/two-step-settings";
import { suggestedPasskeyName } from "@/Utilities/twoStep.mjs";
import { requireStaff, staffRequest } from "../session";

// Two-step login (T37): a code by email, passkeys and the authenticator app.
export default async function TwoStepPage() {
  const staff = await requireStaff({ allowTwoFactorSetUp: true });
  const { status, data } = await staffRequest("/auth/two-step/");
  if (status === 401 || status === 403) redirect("/dashboard/login");
  if (status !== 200) throw new Error(`The staff API answered ${status}`);
  const settingUp = staff.must_set_up_two_factor;

  return (
    <main className="dash-main dash-two-step">
      {!settingUp && <Link href="/dashboard" className="dash-back" prefetch={false}>Back to the overview</Link>}
      <h1 className="dash-heading">Two-step login</h1>
      {settingUp ? (
        <p className="dash-notice-warning dash-text">
          Your role needs two-step login. Set up a passkey or the authenticator app below to carry on.
        </p>
      ) : (
        <p className="dash-help">
          After your password, the dashboard asks for one more thing, so a stolen password isn&apos;t enough
          to sign in as you.
        </p>
      )}
      <TwoStepSettings initial={data} suggestedName={suggestedPasskeyName((await headers()).get("user-agent"))} />
    </main>
  );
}
