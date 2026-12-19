import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import TwoFactorSetupForm from "@/components/DashboardComponents/two-factor-setup-form";
import { staffFetch } from "@/Services/staffApi";
import { ACCESS_COOKIE } from "@/Utilities/staffSession.mjs";
import { requireStaff } from "../../session";

// Setting up the authenticator app, one of the ways of two-step login (T37).
export default async function AuthenticatorAppPage() {
  await requireStaff({ allowTwoFactorSetUp: true });

  // No redirect when it's already set up. Finishing refreshes this page, and
  // redirecting then would lose the recovery codes before they could be read.
  const { status, data } = await staffFetch("/auth/two-factor/setup/", {
    access: (await cookies()).get(ACCESS_COOKIE)?.value,
    forwardedFor: (await headers()).get("x-forwarded-for"),
  });
  if (status === 401 || status === 403) redirect("/dashboard/login");
  if (status !== 200 && status !== 409) throw new Error(`The staff API answered ${status}`);
  const details = status === 200 ? data : null;

  return (
    <main className="dash-center">
      <div className="dash-card">
        <TwoFactorSetupForm qrCode={details?.qr_code} secretKey={details?.key} />
      </div>
    </main>
  );
}
