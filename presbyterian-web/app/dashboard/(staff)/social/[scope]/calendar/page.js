import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBranch } from "@/Services/api";
import { dayKey, monthGrid, monthKey, monthTitle, parseMonth, shiftMonth } from "@/Utilities/meetings.mjs";
import { NATIONAL, isPostScope, scopeName, stageLabel, whenText } from "@/Utilities/socialPosts.mjs";
import { requireStaff, staffRequest } from "../../../../session";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dayLabel(key) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${key}T12:00:00Z`));
}

// The month's planned posts next to the branch's events, so they don't all land on one day.
export default async function PostCalendar({ params, searchParams }) {
  await requireStaff();
  const { scope } = await params;
  if (!isPostScope(scope)) notFound();
  const month = parseMonth((await searchParams).month);

  const [{ status, data }, branch] = await Promise.all([
    staffRequest(`/staff/${encodeURIComponent(scope)}/posts/calendar/?month=${monthKey(month)}`),
    scope === NATIONAL ? null : getBranch(scope),
  ]);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  const base = `/dashboard/social/${scope}`;
  const byDay = {};
  for (const post of data.posts) (byDay[dayKey(post.planned_for)] ??= { posts: [], events: [] }).posts.push(post);
  for (const event of data.events) (byDay[event.date] ??= { posts: [], events: [] }).events.push(event);
  const days = Object.keys(byDay).sort();
  const step = (by) => `${base}/calendar?month=${monthKey(shiftMonth(month, by))}`;

  return (
    <main className="dash-main">
      <Link href={base} className="dash-link" prefetch={false}>← Social posts</Link>
      <h1 className="dash-heading dash-heading-spaced">Calendar</h1>
      <p className="dash-text">
        <strong>{scopeName(scope, branch?.name)}.</strong> Posts with a day and time, with the branch&rsquo;s events in
        grey.
      </p>

      <div className="ws-month-head">
        <Link href={step(-1)} className="btn-ghost" aria-label="Previous month" prefetch={false}>‹</Link>
        <h2 className="dash-subheading">{monthTitle(month)}</h2>
        <Link href={step(1)} className="btn-ghost" aria-label="Next month" prefetch={false}>›</Link>
      </div>
      <table className="ws-month">
        <thead><tr>{DAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {monthGrid(month).map((week) => (
            <tr key={week[0].key}>
              {week.map((day) => (
                <td key={day.key} className={[!day.inMonth && "ws-out", day.key === data.today && "ws-today"].filter(Boolean).join(" ") || undefined}>
                  <span className="ws-date">{day.day}</span>
                  {day.inMonth && (byDay[day.key]?.events || []).map((event) => (
                    <span key={`e${event.id}`} className="ws-chip so-chip-event" title={`Event: ${event.title}`}>{event.title}</span>
                  ))}
                  {day.inMonth && (byDay[day.key]?.posts || []).map((post) => (
                    <Link key={post.id} href={`${base}/${post.id}`} prefetch={false}
                      className={`ws-chip so-chip-${post.stage}`} title={`${stageLabel(post.stage).text}: ${post.title}`}>
                      {post.title}
                    </Link>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* On a phone the grid shows dots; the list carries the detail. Also read out in order. */}
      <div className="ws-month-list">
        {days.length === 0 && <div className="dash-empty"><p>Nothing planned this month.</p></div>}
        {days.map((key) => (
          <section key={key} className="ws-day" aria-label={dayLabel(key)}>
            <h2 className="ws-day-label">{dayLabel(key)}</h2>
            <ul className="dash-rows">
              {byDay[key].events.map((event) => (
                <li key={`e${event.id}`}>
                  <span className="so-row-event">
                    <span className="dash-row-title">{event.title}</span>
                    <span className="dash-row-meta"><span className="dash-badge dash-badge-neutral">Event</span>{event.start_time}</span>
                  </span>
                </li>
              ))}
              {byDay[key].posts.map((post) => (
                <li key={post.id}>
                  <Link href={`${base}/${post.id}`} prefetch={false}>
                    <span className="dash-row-title">{post.title}</span>
                    <span className="dash-row-meta">
                      <span className={`dash-badge dash-badge-${stageLabel(post.stage).tone}`}>{stageLabel(post.stage).text}</span>
                      {whenText(post.planned_for)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
