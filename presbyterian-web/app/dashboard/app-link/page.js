import Link from "next/link";
import { cookies } from "next/headers";
import CrestLogo from "@/components/UniversalComponents/crest-logo";
import AppLinkForm from "@/components/DashboardComponents/app-link-form";
import { APP_LINK_COOKIE, decodeAppLink, fromSearchParams } from "@/Utilities/appLink.mjs";
import { requireStaff } from "../session";

export const metadata = { title: "Sign in to the app", robots: { index: false } };

// The UPCZ app opens this page to sign a staff member in (docs/design/STAFF-APP.md).
export default async function AppLinkPage({ searchParams }) {
  const staff = await requireStaff();
  const link = fromSearchParams(await searchParams) || decodeAppLink((await cookies()).get(APP_LINK_COOKIE)?.value);
  const where = [staff.role_label, staff.branch?.name].filter(Boolean).join(", ");

  return (
    <main className="dash-center">
      <div className="dash-card">
        <CrestLogo className="dash-card-crest" />
        <h1 className="dash-title">Sign in to the UPCZ app</h1>
        {link ? (
          <>
            <p className="dash-text">
              You&apos;ll be signed in to the app as <strong>{staff.name}</strong>
              {where ? ` (${where})` : ""}.
            </p>
            <p className="dash-text">Only continue if you started this from the UPCZ app on this phone.</p>
            <AppLinkForm challenge={link.challenge} state={link.state} />
          </>
        ) : (
          <p className="dash-text">This sign-in link isn&apos;t complete. Please start again from the UPCZ app.</p>
        )}
        <Link href="/dashboard" className="dash-back">
          Back to the dashboard
        </Link>
      </div>
    </main>
  );
}
