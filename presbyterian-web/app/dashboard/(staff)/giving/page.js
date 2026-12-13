import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { canSeeGiving, givingHome, kwacha } from "@/Utilities/giving.mjs";
import { requireStaff, staffRequest } from "../../session";
import { ClearNotices, PayoutsSwitch } from "./giving-client";

export const metadata = { title: "Giving · Dashboard" };

// Every branch at a glance, for superusers. A finance admin goes straight to their branch.
export default async function GivingOverview() {
  const staff = await requireStaff();
  if (!canSeeGiving(staff)) notFound();
  if (!staff.is_superuser) redirect(givingHome(staff));

  const { status, data } = await staffRequest("/staff-giving-overview/");
  if (status === 401) redirect("/dashboard/login");
  if (status === 403) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);
  const unread = data.notices.filter((notice) => !notice.read);

  return (
    <main className="dash-main">
      <header className="dash-page-head">
        <h1 className="dash-heading">Giving</h1>
        <p className="dash-text">
          Every branch&apos;s giving this month, and what is waiting to be paid out. Each branch&apos;s finance admin
          sees only their own branch.
        </p>
      </header>

      <section className="dash-panel" aria-labelledby="switch">
        <h2 id="switch" className="dash-subheading">Payouts</h2>
        {!data.giving_open && <p className="dash-notice dash-notice-warning">Giving in the app is closed: the Lipila key isn&apos;t set in Render yet.</p>}
        {!data.payouts_allowed_by_server && (
          <p className="dash-notice dash-notice-warning">
            Payouts are switched off in the server&apos;s settings (GIVING_PAYOUTS_ENABLED), so nothing is sent whatever this switch says.
          </p>
        )}
        <p className="dash-text">
          {data.payouts_on
            ? "Payouts are on: each branch is sent its received gifts once a day."
            : "Payouts are off: gifts wait in Lipila until they're turned on again."}
        </p>
        <PayoutsSwitch on={data.payouts_on} />
      </section>

      {unread.length > 0 && (
        <section className="dash-panel dash-notice" aria-labelledby="notices">
          <div className="dash-panel-head">
            <h2 id="notices" className="dash-subheading">New notices</h2>
            <ClearNotices />
          </div>
          <ul className="dash-history">
            {unread.map((notice) => <li key={notice.id} className="dash-text">{notice.text}</li>)}
          </ul>
        </section>
      )}

      <section className="dash-section" aria-labelledby="branches">
        <div className="dash-panel-head">
          <h2 id="branches" className="dash-subheading">Branches</h2>
          <Link href="/dashboard/wallets" className="dash-link" prefetch={false}>Branch wallets</Link>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr><th scope="col">Branch</th><th scope="col">This month</th><th scope="col">Waiting to be paid out</th><th scope="col">Held for checking</th><th scope="col">Wallet</th></tr>
            </thead>
            <tbody>
              {data.branches.map((branch) => (
                <tr key={branch.slug}>
                  <td><Link href={`/dashboard/giving/${encodeURIComponent(branch.slug)}`} className="dash-link" prefetch={false}>{branch.name}</Link></td>
                  <td>{kwacha(branch.month)}</td>
                  <td>{kwacha(branch.waiting_payout)}</td>
                  <td>{branch.held > 0 ? <span className="dash-badge dash-badge-warning">{branch.held}</span> : "None"}</td>
                  <td>{branch.wallet ? branch.wallet.status : "Not set up"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
