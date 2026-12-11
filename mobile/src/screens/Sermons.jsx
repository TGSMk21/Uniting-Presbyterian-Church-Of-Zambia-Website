import { useState } from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import Notice from "../components/Notice.jsx";
import { filterMessages } from "../lib/content.js";
import { useResource } from "../lib/useResource.js";
import { messagesResource, sermonsResource } from "../lib/resources.js";
import { usePressedRow } from "../lib/usePressedRow.js";
import SavedNote from "../components/SavedNote.jsx";
import { SPRING_SNAPPY } from "../lib/motion.js";
import HeartButton from "../components/HeartButton.jsx";
import { isFaved, sermonFavItem } from "../lib/favourites.js";
import { formatDuration } from "../lib/events.js";
import { SermonThumb } from "../components/Marks.jsx";

const dayLabel = (iso) =>
  new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const SUBTABS = [
  { id: "sermons", label: "Sermons" },
  { id: "messages", label: "Daily messages" },
];

function SubTabs({ value, onChange }) {
  return (
    <div className="segmented subtabs" role="tablist" aria-label="Sermons or daily messages">
      {SUBTABS.map(({ id, label }) => {
        const on = value === id;
        return (
          <button key={id} type="button" role="tab" aria-selected={on} className="segment"
            onClick={() => onChange(id)}>
            {on && <motion.span layoutId="subtab-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// The row's content; the list item around it belongs to the list (so there is one <li>).
function SermonRow({ sermon, onOpen, pressed, faved, onToggleFav }) {
  return (
    <div className="row-with-action">
      <button type="button" className="list-row sermon-row" data-pressed={pressed || undefined} onClick={() => onOpen(sermon)}>
        <SermonThumb videoId={sermon.video_id} live={sermon.is_live} />
        <span className="grow">
          <span className="row-title block">{sermon.title}</span>
          <span className="t-caption block">
            {[dayLabel(sermon.preached_at), formatDuration(sermon.duration)].filter(Boolean).join(" · ")}
          </span>
          {sermon.reference_verse && <span className="row-ref block">{sermon.reference_verse}</span>}
        </span>
      </button>
      <HeartButton active={faved} onToggle={onToggleFav} label="Save this sermon" />
    </div>
  );
}

function MessageRow({ row, onOpen, pressed }) {
  return (
    <li>
      <button type="button" className="list-row" data-pressed={pressed || undefined} onClick={() => onOpen(row)}>
        <span className="grow">
          <span className="row-title row-title-serif block">{row.title}</span>
          <span className="t-caption block">{dayLabel(row.date)}{row.reference_verse ? ` · ${row.reference_verse}` : ""}</span>
        </span>
        <CaretRight size={18} className="chev" />
      </button>
    </li>
  );
}

export default function SermonsTab({ profile, onOpenProfile, onOpenSermon, onOpenMessage, favs, onToggleFav }) {
  const branchSlug = profile?.branchSlug ?? "";
  const reduced = useReducedMotionConfig();
  const [tab, setTab] = useState("sermons");
  const [q, setQ] = useState("");
  const [pressedId, markPressed] = usePressedRow();
  const sermons = useResource(branchSlug ? sermonsResource(branchSlug) : null);
  const messages = useResource(branchSlug ? messagesResource(branchSlug) : null);

  if (!branchSlug) {
    return (
      <>
        <header className="screen-intro"><h1 className="t-display">Sermons</h1></header>
        <Notice kind="info" action={
          <button type="button" className="button button-primary notice-action" onClick={onOpenProfile}>Choose your branch</button>
        }>
          Choose your branch and the app will show your branch's sermons and daily messages.
        </Notice>
      </>
    );
  }

  const sermonRows = sermons.data?.sermons ?? [];
  const allMessages = messages.data?.messages ?? [];
  const messageRows = filterMessages(allMessages, q);
  const loading = (sermons.status === "loading" && !sermons.data) || (messages.status === "loading" && !messages.data);

  return (
    <>
      <header className="screen-intro">
        <h1 className="t-display">Sermons</h1>
        <p className="t-callout screen-lede">Watch sermons again, and read past daily messages.</p>
      </header>
      <SubTabs value={tab} onChange={setTab} />

      {tab === "sermons" && (
        <>
          <SavedNote entry={sermons} onRetry={sermons.refresh} />
          {loading && <div className="card home-card skeleton sk-card" aria-hidden="true" />}
          {!loading && sermonRows.length === 0 && (
            <div className="card empty-card">
              <p className="t-callout">{sermons.source === "offline" ? "No internet right now, and no sermons saved yet." : "No sermons yet. They appear here when your branch's YouTube channel is synced."}</p>
            </div>
          )}
          {!loading && sermonRows.length > 0 && (
            <motion.ul className="list sermon-list" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16, ease: "easeOut" }}>
              {sermonRows.map((s) => (
                <li key={s.id}>
                  <SermonRow sermon={s} pressed={pressedId === `s:${s.id}`}
                    onOpen={(item) => { markPressed(`s:${item.id}`); onOpenSermon(item); }}
                    faved={isFaved(favs, "sermons", s.id)} onToggleFav={() => onToggleFav("sermons", sermonFavItem(s, branchSlug))} />
                </li>
              ))}
            </motion.ul>
          )}
        </>
      )}

      {tab === "messages" && (
        <>
          <label className="field search-field">
            <span className="search-box">
              <MagnifyingGlass size={18} aria-hidden="true" />
              <input className="input search-input" type="search" placeholder="Search the messages"
                value={q} onChange={(event) => setQ(event.target.value)} aria-label="Search daily messages" />
            </span>
          </label>
          <SavedNote entry={messages} onRetry={messages.refresh} />
          {loading && <div className="card home-card skeleton sk-card" aria-hidden="true" />}
          {!loading && allMessages.length === 0 && (
            <div className="card empty-card">
              <p className="t-callout">No daily messages yet. They appear here once your minister publishes them.</p>
            </div>
          )}
          {!loading && allMessages.length > 0 && (
            <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16, ease: "easeOut" }}>
              {messageRows.length === 0 ? (
                <div className="card empty-card">
                  <p className="t-callout">{`No messages match “${q.trim()}”.`}</p>
                </div>
              ) : (
                <ul className="list">
                  {messageRows.map((row) => (
                    <MessageRow key={row.id} row={row} pressed={pressedId === `m:${row.id}`}
                      onOpen={(item) => { markPressed(`m:${item.id}`); onOpenMessage(item); }} />
                  ))}
                </ul>
              )}
            </motion.div>
          )}
        </>
      )}
    </>
  );
}
