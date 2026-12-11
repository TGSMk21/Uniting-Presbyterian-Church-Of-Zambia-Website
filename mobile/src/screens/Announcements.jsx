import { motion, useReducedMotionConfig } from "motion/react";
import Notice from "../components/Notice.jsx";
import { PushPin } from "@phosphor-icons/react/dist/csr/PushPin";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { sortAnnouncements } from "../lib/announcements.js";
import { unreadOf } from "../lib/marks.js";
import { usePressedRow } from "../lib/usePressedRow.js";

export function AnnouncementBody({ announcement }) {
  const paragraphs = String(announcement.body ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return (
    <>
      <p className="t-caption sheet-para">
        {announcement.is_pinned ? "Pinned · " : ""}
        {new Date(`${String(announcement.starts_on).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
      </p>
      {paragraphs.map((p, i) => (
        <p key={i} className="t-body sheet-para">{p}</p>
      ))}
    </>
  );
}

export default function AnnouncementsTab({ profile, onOpenProfile, data, status, source, readMarks, onOpenAnnouncement }) {
  const reduced = useReducedMotionConfig();
  const [pressedId, markPressed] = usePressedRow();

  if (!profile?.branchSlug) {
    return (
      <>
        <header className="screen-intro"><h1 className="t-display">Announcements</h1></header>
        <Notice kind="info" action={
          <button type="button" className="button button-primary notice-action" onClick={onOpenProfile}>Choose your branch</button>
        }>
          Choose your branch and the app will show your branch's announcements.
        </Notice>
      </>
    );
  }

  const rows = sortAnnouncements(data?.announcements ?? []);
  const unread = new Set(unreadOf(rows, readMarks).map((a) => String(a.id)));
  const loading = status === "loading" && !data;

  return (
    <>
      <header className="screen-intro">
        <h1 className="t-display">Announcements</h1>
        <p className="t-callout screen-lede">News from your branch.</p>
      </header>
      {source === "cache" && <p className="t-callout offline-note">You're offline. Showing what was saved on this phone.</p>}
      {loading && <div className="card home-card skeleton sk-card" aria-hidden="true" />}
      {!loading && rows.length === 0 && (
        <div className="card empty-card">
          <p className="t-callout">{source === "offline" ? "No internet right now, and no announcements saved yet." : "No announcements right now. News from your branch appears here when it's posted."}</p>
        </div>
      )}
      {!loading && rows.length > 0 && (
        <motion.ul className="list" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16, ease: "easeOut" }}>
          {rows.map((a) => (
            <li key={a.id}>
              <button type="button" className={`list-row notice-row${unread.has(String(a.id)) ? " is-new" : ""}`}
                data-pressed={pressedId === String(a.id) || undefined}
                onClick={() => { markPressed(a.id); onOpenAnnouncement(a); }}>
                <span className="grow">
                  <span className="notice-meta">
                    {unread.has(String(a.id)) && <span className="new-mark">New</span>}
                    {a.is_pinned && <span className="pin-mark"><PushPin size={12} weight="fill" aria-hidden="true" /> Pinned</span>}
                    <span>{new Date(`${String(a.starts_on).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</span>
                  </span>
                  <span className="notice-title block">{a.title}</span>
                  {a.body && <span className="notice-excerpt block">{String(a.body).split(/\n/)[0]}</span>}
                </span>
                <CaretRight size={18} className="chev" />
              </button>
            </li>
          ))}
        </motion.ul>
      )}
    </>
  );
}
