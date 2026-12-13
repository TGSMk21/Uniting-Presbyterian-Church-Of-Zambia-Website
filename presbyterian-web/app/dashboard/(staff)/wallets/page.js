import { notFound, redirect } from "next/navigation";
import { kwacha } from "@/Utilities/giving.mjs";
import { requireStaff, staffRequest } from "../../session";
import { allBranches } from "../../staff-data";
import { WalletForm } from "../giving/giving-client";

export const metadata = { title: "Branch wallets · Dashboard" };

function when(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lusaka", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(value));
}

// Where each branch's app gifts are paid out. Superusers only; every change needs a code.
export default async function Wallets() {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const [{ status, data }, branches] = await Promise.all([staffRequest("/staff-giving-wallets/"), allBranches()]);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);
  const wallets = data.results ?? data;
  const withWallet = new Set(wallets.map((wallet) => wallet.branch));
  const without = branches.filter((branch) => !withWallet.has(branch.slug));

  return (
    <main className="dash-main">
      <header className="dash-page-head">
        <h1 className="dash-heading">Branch wallets</h1>
        <p className="dash-text">
          The Mobile Money wallet each branch&apos;s app gifts are paid out to, once a day. Every change needs a code from
          your authenticator app, is kept in the change history, and is told to every superuser and the branch&apos;s
          finance admin. A new or changed number gets a K1 check and waits 24 hours before any gifts are paid to it.
        </p>
      </header>

      {without.length > 0 && (
        <section className="dash-panel" aria-labelledby="add-wallet">
          <h2 id="add-wallet" className="dash-subheading">Add a wallet</h2>
          <p className="dash-text">{without.length} branch{without.length === 1 ? " has" : "es have"} no wallet yet. Their gifts wait until one is added.</p>
          <WalletForm wallet={null} branches={without} />
        </section>
      )}

      <section className="dash-section" aria-labelledby="wallets">
        <h2 id="wallets" className="dash-subheading">Wallets</h2>
        {wallets.length === 0 ? <p className="dash-empty">No wallets yet.</p> : (
          <ul className="dash-rows">
            {wallets.map((wallet) => (
              <li key={wallet.id} className="dash-panel">
                <div className="dash-panel-head">
                  <h3 className="dash-subheading">{wallet.branch_name}</h3>
                  <span className="dash-badge dash-badge-neutral">{wallet.status}</span>
                </div>
                <p className="dash-text">
                  {wallet.network === "airtel" ? "Airtel Money" : wallet.network === "mtn" ? "MTN MoMo" : "Zamtel Kwacha"}{" "}
                  {wallet.number}, registered to {wallet.name_on_wallet}. Daily limit {kwacha(wallet.daily_limit)}.
                </p>
                <p className="dash-row-meta">Last changed {when(wallet.changed_at)}{wallet.verified_at ? `. K1 check arrived ${when(wallet.verified_at)}.` : "."}</p>
                <WalletForm wallet={wallet} branches={[]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
