import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isBranchSlug } from "@/Utilities/branchContent.mjs";
import {
  GIFT_STATUSES, GIVING_TYPES, PAYOUT_STATUSES, SOURCES, canSeeGiving, giftFilters, givingApiPath, givingExportHref,
  kwacha, labelOf, monthLabel, networkLabel, statusTone,
} from "@/Utilities/giving.mjs";
import { requireStaff, staffRequest } from "../../../session";
import { AddGiftForm, ClearNotices, GiftActions, SettlePayout } from "../giving-client";

export const metadata = { title: "Giving · Dashboard" };

function day(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka", day: "numeric", month: "short", year: "numeric" })
    .format(new Date(value.length === 10 ? `${value}T12:00:00` : value));
}

function Totals({ title, figures }) {
  return (
    <div className="dash-card dash-stat">
      <h3 className="dash-stat-title">{title}</h3>
      <p className="dash-stat-figure">{kwacha(figures.total)}</p>
      <dl className="dash-stat-split">
        <div><dt>Tithe</dt><dd>{kwacha(figures.tithe)}</dd></div>
        <div><dt>Offering</dt><dd>{kwacha(figures.offering)}</dd></div>
        <div><dt>Projects</dt><dd>{kwacha(figures.project)}</dd></div>
        <div><dt>In the app</dt><dd>{kwacha(figures.app)}</dd></div>
        <div><dt>Cash and bank</dt><dd>{kwacha(figures.hand_entered)}</dd></div>
      </dl>
    </div>
  );
}

export default async function BranchGiving({ params, searchParams }) {
  const staff = await requireStaff();
  const { branch } = await params;
  if (!isBranchSlug(branch) || !canSeeGiving(staff)) notFound();
  if (!staff.is_superuser && staff.branch?.slug !== branch) notFound();
  const query = await searchParams;

  const [summary, gifts, payouts, notices] = await Promise.all([
    staffRequest(givingApiPath(branch, "summary", query)),
    staffRequest(givingApiPath(branch, "gifts", query)),
    staffRequest(givingApiPath(branch, "payouts")),
    staff.is_superuser ? Promise.resolve({ status: 204, data: null }) : staffRequest("/staff-giving-notices/"),
  ]);
  const statuses = [summary.status, gifts.status, payouts.status];
  if (statuses.includes(401)) redirect("/dashboard/login");
  if (statuses.includes(403) || statuses.includes(404)) notFound();
  if (gifts.status === 400) redirect(`/dashboard/giving/${encodeURIComponent(branch)}`);
  if (statuses.some((status) => status !== 200)) throw new Error(`The staff API answered ${statuses.join(", ")}`);

  const data = summary.data;
  const rows = gifts.data.results || [];
  const unread = (notices.data?.results || []).filter((notice) => !notice.read);
  const filters = giftFilters(query, { withPage: false });
  const current = new URLSearchParams(filters.slice(1));
  const page = Number(query.page) > 1 ? Number(query.page) : 1;
  const pageLink = (number) => {
    const next = new URLSearchParams(current);
    if (number > 1) next.set("page", String(number));
    const text = next.toString();
    return `/dashboard/giving/${encodeURIComponent(branch)}${text ? `?${text}` : ""}`;
  };
  const yearLink = (year) => `/dashboard/giving/${encodeURIComponent(branch)}?year=${year}`;
  const filtered = current.toString() !== "";

  return (
    <main className="dash-main">
      {staff.is_superuser && <Link href="/dashboard/giving" className="dash-link" prefetch={false}>← All branches</Link>}
      <header className="dash-page-head">
        <h1 className="dash-heading">Giving: {data.branch.name}</h1>
        <p className="dash-text">
          Tithes, offerings and project gifts, from the app and entered by hand. Only this branch&apos;s finance admin
          and the church&apos;s superusers can see this page.
        </p>
      </header>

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

      <section className="dash-section" aria-label="Totals">
        <div className="dash-card-grid">
          <Totals title="This week" figures={data.totals.week} />
          <Totals title="This month" figures={data.totals.month} />
          <Totals title={`${data.year}`} figures={data.totals.year} />
        </div>
      </section>

      <section className="dash-panel" aria-labelledby="payouts-now">
        <h2 id="payouts-now" className="dash-subheading">Payouts to the branch&apos;s wallet</h2>
        <dl className="dash-stat-split">
          <div><dt>Waiting to be paid out</dt><dd>{kwacha(data.waiting_payout)}</dd></div>
          <div><dt>Held for checking</dt><dd>{data.held.count} ({kwacha(data.held.amount)})</dd></div>
          <div><dt>Waiting for the payer</dt><dd>{data.pending}</dd></div>
          <div>
            <dt>Wallet</dt>
            <dd>{data.wallet ? `${data.wallet.network} ${data.wallet.number}, ${data.wallet.name_on_wallet}: ${data.wallet.status}` : "Not set up yet. A superuser adds it."}</dd>
          </div>
        </dl>
        {payouts.data.results?.length > 0 ? (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr><th scope="col">Day</th><th scope="col">What</th><th scope="col">Amount</th><th scope="col">Gifts</th><th scope="col">Status</th><th scope="col"><span className="dash-hidden">Actions</span></th></tr>
              </thead>
              <tbody>
                {payouts.data.results.map((payout) => (
                  <tr key={payout.id}>
                    <td>{day(payout.for_date)}</td>
                    <td>{payout.kind === "check" ? "K1 check of the wallet" : "Daily payout"}<br /><span className="dash-row-meta">{payout.reference}</span></td>
                    <td>{kwacha(payout.amount)}{Number(payout.fee) > 0 && <span className="dash-row-meta"> after a {kwacha(payout.fee)} fee</span>}</td>
                    <td>{payout.gift_count}</td>
                    <td>
                      <span className={`dash-badge dash-badge-${statusTone(payout.status)}`}>{PAYOUT_STATUSES[payout.status] ?? payout.status}</span>
                      {(payout.hold_reason || payout.gateway_message) && <span className="dash-row-meta"> {payout.hold_reason || payout.gateway_message}</span>}
                    </td>
                    <td>{staff.is_superuser && payout.status === "held" && <SettlePayout branch={branch} payout={payout} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="dash-text">No payouts yet.</p>}
      </section>

      <section className="dash-panel" aria-labelledby="by-month">
        <div className="dash-panel-head">
          <h2 id="by-month" className="dash-subheading">By month, {data.year}</h2>
          <span className="dash-links">
            <Link href={yearLink(data.year - 1)} className="dash-link" prefetch={false}>{data.year - 1}</Link>
            {data.year < new Date(data.today).getFullYear() && (
              <Link href={yearLink(data.year + 1)} className="dash-link" prefetch={false}>{data.year + 1}</Link>
            )}
          </span>
        </div>
        {data.months.length === 0 ? <p className="dash-text">Nothing received in {data.year}.</p> : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead><tr><th scope="col">Month</th><th scope="col">Tithe</th><th scope="col">Offering</th><th scope="col">Projects</th><th scope="col">Total</th></tr></thead>
              <tbody>
                {data.months.map((row) => (
                  <tr key={row.month}>
                    <td>{monthLabel(row.month)}</td><td>{kwacha(row.tithe)}</td><td>{kwacha(row.offering)}</td>
                    <td>{kwacha(row.project)}</td><td><strong>{kwacha(row.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="dash-panel" aria-labelledby="projects">
        <h2 id="projects" className="dash-subheading">Projects members can give to</h2>
        <p className="dash-text">
          The branch&apos;s ongoing projects appear in the app&apos;s Give page. Add or finish projects in{" "}
          {staff.is_superuser ? "Branch content" : "the branch's content, with its minister or content editor"}.
        </p>
        {data.projects.length === 0 ? <p className="dash-text">No ongoing projects.</p> : (
          <ul className="dash-history">
            {data.projects.map((project) => (
              <li key={project.id} className="dash-history-what"><span>{project.title}</span><span>{kwacha(project.given)} given</span></li>
            ))}
          </ul>
        )}
      </section>

      <section className="dash-section" aria-labelledby="gifts">
        <div className="dash-panel-head">
          <h2 id="gifts" className="dash-subheading">Gifts</h2>
          <a href={givingExportHref(branch, query)} className="dash-link">Download as a spreadsheet (CSV)</a>
        </div>
        <AddGiftForm branch={branch} projects={data.projects} today={String(data.today)} />
        <form method="get" action={`/dashboard/giving/${encodeURIComponent(branch)}`} className="dash-media-filters" role="search">
          <label className="dash-field"><span>From</span><input type="date" name="from" defaultValue={current.get("from") || ""} /></label>
          <label className="dash-field"><span>To</span><input type="date" name="to" defaultValue={current.get("to") || ""} /></label>
          <label className="dash-field">
            <span>Kind</span>
            <select name="type" defaultValue={current.get("type") || ""}>
              <option value="">All</option>
              {GIVING_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="dash-field">
            <span>From where</span>
            <select name="source" defaultValue={current.get("source") || ""}>
              <option value="">All</option>
              {SOURCES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="dash-field">
            <span>Status</span>
            <select name="status" defaultValue={current.get("status") || ""}>
              <option value="">All</option>
              {GIFT_STATUSES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="dash-field"><span>Name or reference</span><input type="search" name="q" defaultValue={current.get("q") || ""} maxLength={100} /></label>
          <button type="submit" className="btn-ghost">Show</button>
          {filtered && <Link href={`/dashboard/giving/${encodeURIComponent(branch)}`} className="dash-link" prefetch={false}>Clear</Link>}
        </form>

        {rows.length === 0 ? <p className="dash-empty">{filtered ? "No gifts match." : "No gifts yet."}</p> : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Day</th><th scope="col">Kind</th><th scope="col">Amount</th><th scope="col">Given by</th>
                  <th scope="col">From where</th><th scope="col">Status</th><th scope="col"><span className="dash-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((gift) => (
                  <tr key={gift.id} className={gift.status === "void" ? "dash-row-failed" : undefined}>
                    <td>{day(gift.received_on)}</td>
                    <td>{gift.project_title ? `Project: ${gift.project_title}` : labelOf(GIVING_TYPES, gift.giving_type)}</td>
                    <td>{kwacha(gift.amount)}</td>
                    <td>{gift.member_name || "Anonymous"}{gift.payer_number && <span className="dash-row-meta"> {gift.payer_number}</span>}</td>
                    <td>
                      {gift.source === "app" ? `The app${gift.network ? `, ${networkLabel(gift.network)}` : ""}` : gift.payment_method === "bank" ? "Bank transfer" : "Cash"}
                      <br /><span className="dash-row-meta">{gift.reference_number}</span>
                    </td>
                    <td>
                      <span className={`dash-badge dash-badge-${statusTone(gift.status)}`}>{labelOf(GIFT_STATUSES, gift.status)}</span>
                      {(gift.hold_reason || gift.void_reason) && <span className="dash-row-meta"> {gift.void_reason || gift.hold_reason}</span>}
                      {gift.payout_reference && <span className="dash-row-meta"> Paid out in {gift.payout_reference}</span>}
                      {gift.notes && <span className="dash-row-meta dash-prewrap"> {gift.notes}</span>}
                    </td>
                    <td><GiftActions branch={branch} gift={gift} superuser={staff.is_superuser} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(gifts.data.previous || gifts.data.next) && (
          <nav className="dash-pager" aria-label="Pages">
            {gifts.data.previous ? <Link href={pageLink(page - 1)} className="dash-link" prefetch={false}>Newer</Link> : <span />}
            <span className="dash-row-meta">Page {page}</span>
            {gifts.data.next ? <Link href={pageLink(page + 1)} className="dash-link" prefetch={false}>Older</Link> : <span />}
          </nav>
        )}
      </section>
    </main>
  );
}
