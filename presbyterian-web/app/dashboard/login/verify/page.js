import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import CodeForm from "@/components/DashboardComponents/code-form";
import EmailCodeStep from "@/components/DashboardComponents/email-code-step";
import PasskeySignIn from "@/components/DashboardComponents/passkey-sign-in";
import { CHALLENGE_COOKIE } from "@/Utilities/staffSession.mjs";
import { TWO_STEP_COOKIE, WAY_NAMES, currentWay, otherWays, readTwoStep } from "@/Utilities/twoStep.mjs";

const OTHER_WAY_LABELS = {
  email: "Email me a code",
  passkey: "Use a passkey",
  app: "Use the authenticator app",
  recovery: "Use a recovery code",
};

export default async function VerifyPage({ searchParams }) {
  const store = await cookies();
  const info = readTwoStep(store.get(TWO_STEP_COOKIE)?.value);
  if (!store.get(CHALLENGE_COOKIE)?.value || !info) redirect("/dashboard/login");
  const way = currentWay(info, (await searchParams)?.way);
  const others = otherWays(info, way);

  return (
    <main className="dash-center">
      <div className="dash-card">
        {way === "email" && (
          <>
            <h1 className="dash-title">Check your email</h1>
            <EmailCodeStep emailHint={info.emailHint} sent={info.sent} />
          </>
        )}
        {way === "passkey" && (
          <>
            <h1 className="dash-title">Use your passkey</h1>
            <p className="dash-text">Use the passkey on this phone or computer, or on a phone or security key near it.</p>
            <PasskeySignIn />
          </>
        )}
        {way === "app" && (
          <>
            <h1 className="dash-title">Enter your code</h1>
            <p className="dash-text">Open your authenticator app and enter the 6-digit code for UPCZ Staff.</p>
            <CodeForm way="app" />
          </>
        )}
        {way === "recovery" && (
          <>
            <h1 className="dash-title">Enter a recovery code</h1>
            <p className="dash-text">Each of the recovery codes you saved works once.</p>
            <CodeForm way="recovery" />
          </>
        )}
        {others.length > 0 && (
          <nav className="dash-other-ways" aria-label="Other ways to sign in">
            <h2 className="dash-other-ways-title">Use another way</h2>
            <ul>
              {others.map((other) => (
                <li key={other}>
                  <Link href={`/dashboard/login/verify?way=${other}`} prefetch={false} className="dash-link" aria-label={`${OTHER_WAY_LABELS[other]} (${WAY_NAMES[other]})`}>
                    {OTHER_WAY_LABELS[other]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <Link href="/dashboard/login" className="dash-back">
          Start again
        </Link>
      </div>
    </main>
  );
}
