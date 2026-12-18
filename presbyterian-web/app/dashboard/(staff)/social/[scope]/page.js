import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import FacebookCard from "@/components/DashboardComponents/facebook-card";
import { getBranch } from "@/Services/api";
import { facebookProblem } from "@/Utilities/facebookConnect.mjs";
import { EMPTY, NATIONAL, TABS, isPostScope, postSummary, scopeName, stageLabel, summaryText, tabOf } from "@/Utilities/socialPosts.mjs";
import { requireStaff, staffRequest } from "../../../session";

const SAVED = { deleted: "Deleted." };
const FACEBOOK_NOTICES = {
  connected: "The Facebook page is connected. Approved posts with a day and time now go to it by themselves.",
  disconnected: "The Facebook page is disconnected. Approved posts need sharing from the phone.",
};

// A branch's posts for Facebook and WhatsApp, in four lists (docs/design/SOCIAL.md).
export default async function PostList({ params, searchParams }) {
  const staff = await requireStaff();
  const { scope } = await params;
  if (!isPostScope(scope)) notFound();
  const query = await searchParams;
  const tab = tabOf(query.tab);
  const page = /^[1-9]\d{0,4}$/.test(query.page ?? "") ? Number(query.page) : 1;
  const base = `/dashboard/social/${scope}`;

  // The API decides who can look after which branch's posts; this page only asks it.
  const [list, counts, branch, facebook] = await Promise.all([
    staffRequest(`/staff/${encodeURIComponent(scope)}/posts/?tab=${tab}&page=${page}`),
    staffRequest(`/staff/${encodeURIComponent(scope)}/posts/summary/`),
    scope === NATIONAL ? null : getBranch(scope),
    staffRequest(`/staff/${encodeURIComponent(scope)}/facebook/`),
  ]);
  if (list.status === 401) redirect("/dashboard/login");
  if (list.status === 403 || list.status === 404) notFound();
  if (list.status !== 200) throw new Error(`The staff API answered ${list.status}`);
  const rows = list.data.results || [];
  const summary = counts.status === 200 ? counts.data : null;
  const saved = Object.hasOwn(SAVED, query.saved ?? "") ? SAVED[query.saved] : null;
  const pageLink = (number) => `${base}?tab=${tab}${number > 1 ? `&page=${number}` : ""}`;

  return (
    <main className="dash-main">
      {staff.posts === "all" && <Link href="/dashboard/social" className="dash-link" prefetch={false}>← All branches</Link>}
      <h1 className="dash-heading dash-heading-spaced">Social posts</h1>
      <p className="dash-text">
        <strong>{scopeName(scope, branch?.name)}.</strong> Posts for Facebook and WhatsApp. The minister approves each
        one before it goes out, then you post it and mark where it went.
        {facebook.status === 200 && facebook.data.connected && !facebook.data.needs_connecting_again
          ? " Facebook posts planned ones by itself."
          : ""}
      </p>
      {summary && summaryText(summary) && <p className="dash-help">{summaryText(summary)}</p>}
      {saved && <p className="dash-notice" role="status">{saved}</p>}
      <div className="dash-toolbar">
        <Link href={`${base}/new`} className="btn-primary" prefetch={false}>Write a post</Link>
        <Link href={`${base}/calendar`} className="btn-ghost" prefetch={false}>Calendar</Link>
      </div>

      <nav className="dash-tabs" aria-label="Posts by stage">
        {TABS.map(({ value, label }) => (
          <Link key={value} href={`${base}?tab=${value}`} prefetch={false} aria-current={value === tab ? "page" : undefined}>
            {label}{summary?.[value] ? ` (${summary[value]})` : ""}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="dash-empty"><p className="dash-text">{EMPTY[tab]}</p></div>
      ) : (
        <ul className="dash-rows">
          {rows.map((post) => {
            const stage = stageLabel(post.stage);
            return (
              <li key={post.id}>
                <Link href={`${base}/${post.id}`} prefetch={false}>
                  <span className="dash-row-title">{post.title}</span>
                  <span className="dash-row-meta">
                    <span className={`dash-badge dash-badge-${stage.tone}`}>{stage.text}</span>
                    {postSummary(post)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {(list.data.previous || list.data.next) && (
        <nav className="dash-pager" aria-label="More">
          {list.data.previous ? <Link href={pageLink(page - 1)} prefetch={false}>← Previous</Link> : <span />}
          <span>Page {page}</span>
          {list.data.next ? <Link href={pageLink(page + 1)} prefetch={false}>Next →</Link> : <span />}
        </nav>
      )}

      {facebook.status === 200 && (
        <FacebookCard
          scope={scope}
          status={facebook.data}
          notice={Object.hasOwn(FACEBOOK_NOTICES, query.facebook ?? "") ? FACEBOOK_NOTICES[query.facebook] : null}
          problem={facebookProblem(query.facebook_problem)}
        />
      )}
    </main>
  );
}
