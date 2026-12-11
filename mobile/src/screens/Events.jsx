import { useEffect, useState } from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { CalendarPlus } from "@phosphor-icons/react/dist/csr/CalendarPlus";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Clock } from "@phosphor-icons/react/dist/csr/Clock";
import { MapPin } from "@phosphor-icons/react/dist/csr/MapPin";
import Notice from "../components/Notice.jsx";
import { DateStamp } from "../components/Marks.jsx";
import { dayAria, eventsOnDate, eventLabel, formatTime, monthGrid, dotsFor, splitEvents, todayIso } from "../lib/events.js";
import { useResource } from "../lib/useResource.js";
import { eventsResource, sermonsResource } from "../lib/resources.js";
import { usePressedRow } from "../lib/usePressedRow.js";
import SavedNote from "../components/SavedNote.jsx";
import { getPrefs } from "../lib/storage.js";
import { toggleAdded, addToPhoneCalendar, removeFromPhoneCalendar } from "../lib/calendarStore.js";
import { notificationPermission, notificationStatus, scheduleEventReminders, cancelEventReminders, syncReminders } from "../lib/reminders.js";
import { SPRING_SNAPPY } from "../lib/motion.js";

const VIEWS = [
  { id: "list", label: "List" },
  { id: "calendar", label: "Calendar" },
];

function ViewSwitch({ value, onChange }) {
  return (
    <div className="segmented subtabs" role="tablist" aria-label="List or calendar">
      {VIEWS.map(({ id, label }) => {
        const on = value === id;
        return (
          <button key={id} type="button" role="tab" aria-selected={on} className="segment" onClick={() => onChange(id)}>
            {on && <motion.span layoutId="view-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function EventBody({ event, branchSlug, added = [], onAddedChange }) {
  const [prefs] = useState(() => getPrefs());
  const isAdded = added.includes(String(event.id));
  const [remindersOn, setRemindersOn] = useState(false);
  const [phoneCal, setPhoneCal] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAdded) return;
    notificationStatus().then((status) => setRemindersOn(status === "granted"));
  }, [isAdded]);

  const toggle = async () => {
    setBusy(true);
    const wasAdded = isAdded;
    const list = await toggleAdded(prefs, event.id);
    const nowAdded = list.includes(String(event.id));
    onAddedChange?.(list);
    if (!wasAdded && nowAdded) {
      setPhoneCal(await addToPhoneCalendar(event, prefs));
      const perm = await notificationPermission();
      setRemindersOn(perm === "granted" && (await scheduleEventReminders(event, { branchSlug })));
    } else if (wasAdded && !nowAdded) {
      await removeFromPhoneCalendar(event, prefs);
      setPhoneCal(null);
      await cancelEventReminders(event.id);
      setRemindersOn(false);
    }
    setBusy(false);
  };

  const today = todayIso();
  const past = event.date < today;
  const paragraphs = String(event.details ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const start = formatTime(event.start_time);
  const end = formatTime(event.end_time);
  const timeRange = start && end ? `${start} to ${end}` : start || end;
  const when = timeRange ? `${eventLabel(event, today)}, ${timeRange}` : eventLabel(event, today);

  return (
    <>
      <div className="event-meta">
        <p className="t-caption event-meta-row">
          <Clock size={16} className="event-meta-icon" aria-hidden="true" />
          <span>{when}</span>
        </p>
        {event.location && (
          <p className="t-caption event-meta-row">
            <MapPin size={16} className="event-meta-icon" aria-hidden="true" />
            <span>{event.location}</span>
          </p>
        )}
      </div>
      {paragraphs.map((p, i) => (
        <p key={i} className="t-body sheet-para">{p}</p>
      ))}
      {event.photos?.length > 0 && (
        <div className="photo-row" aria-label="Photos">
          {event.photos.map((photo) => (
            <img
              key={photo.id}
              className="event-photo"
              src={photo.thumb || photo.url}
              alt=""
              width={256}
              height={168}
              loading="lazy"
              onError={(e) => { e.currentTarget.style.display = "none"; }}
            />
          ))}
        </div>
      )}
      {past ? (
        <>
          <p className="t-body sheet-para setting-note">This event has passed.</p>
          {isAdded && (
            <button type="button" className="button button-quiet add-button" onClick={toggle} disabled={busy}>
              Remove from my events
            </button>
          )}
        </>
      ) : (
        <>
          <button type="button" className={`button ${isAdded ? "button-quiet" : "button-primary"} add-button`}
            onClick={toggle} disabled={busy}>
            {isAdded ? <><Check size={18} weight="bold" /> Added. Tap to remove</> : <><CalendarPlus size={18} /> Add to calendar</>}
          </button>
          <p className="t-body sheet-para setting-note">
            {isAdded
              ? <>
                  {phoneCal === "added" && "In your phone's calendar. "}
                  {phoneCal === "denied" && "Not put in your phone's calendar, because calendar access is off. You can allow it in your phone's settings. "}
                  {phoneCal === "failed" && "Your phone's calendar couldn't be updated. The event is still saved in this app. "}
                  {remindersOn
                    ? "Reminders are set for the evening before and the morning of."
                    : "Reminders are off. Allow notifications in Settings to get them."}
                </>
              : "Adding it puts it in your phone's calendar and sets a reminder the evening before and the morning of. We'll ask your phone's permission first."}
          </p>
        </>
      )}
    </>
  );
}

function CalendarView({ events, sermons, added, onPickDay, day, onOpenEvent, pressedId, markPressed }) {
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const weeks = monthGrid(cursor.y, cursor.m);
  const dots = dotsFor({ events, sermons, added });
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const dayEvents = eventsOnDate(events, day);
  const daySermons = sermons.filter((s) => String(s.preached_at ?? "").slice(0, 10) === day);
  const today = todayIso();

  return (
    <>
      <div className="cal-head">
        <button type="button" className="icon-button" aria-label="Previous month"
          onClick={() => setCursor((c) => ({ y: c.m === 0 ? c.y - 1 : c.y, m: (c.m + 11) % 12 }))}>
          <CaretLeft size={20} />
        </button>
        <span className="t-headline">{monthName}</span>
        <button type="button" className="icon-button" aria-label="Next month"
          onClick={() => setCursor((c) => ({ y: c.m === 11 ? c.y + 1 : c.y, m: (c.m + 1) % 12 }))}>
          <CaretRight size={20} />
        </button>
      </div>
      <div className="cal-weekdays" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="t-micro">{d}</span>)}
      </div>
      <div className="cal-grid" aria-label={monthName}>
        {weeks.flat().map((cell) => {
          const dot = dots[cell.iso];
          const on = cell.iso === day;
          const isTodayCell = cell.iso === today;
          return (
            <button key={cell.iso} type="button" aria-pressed={on}
              aria-label={dayAria(cell.iso, dot)}
              className={`cal-cell${cell.inMonth ? "" : " cal-out"}${on ? " cal-on" : ""}${isTodayCell ? " cal-today" : ""}`}
              onClick={() => onPickDay(cell.iso)}>
              <span className="cal-day">{cell.day}</span>
              {dot && (
                <span className="cal-dots" aria-hidden="true">
                  {dot.sermon && <span className="cal-dot cal-dot-sermon" />}
                  {dot.event && <span className={`cal-dot cal-dot-event${dot.added ? " cal-dot-added" : ""}`} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="cal-day-list">
        <h2 className="t-overline section-label">{new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</h2>
        {dayEvents.length === 0 && daySermons.length === 0 && <p className="t-callout">Nothing this day.</p>}
        <ul className="list">
          {dayEvents.map((event) => (
            <li key={`e${event.id}`}>
              <button type="button" className="list-row" data-pressed={pressedId === String(event.id) || undefined}
                onClick={() => { markPressed(event.id); onOpenEvent(event); }}>
                <span className="grow">
                  <span className="t-body block">{event.title}</span>
                  <span className="t-caption block">{formatTime(event.start_time)} · {event.location}{added.includes(String(event.id)) ? " · Added" : ""}</span>
                </span>
              </button>
            </li>
          ))}
          {daySermons.map((s) => (
            <li key={`s${s.id}`} className="cal-sermon">
              <div className="list-row static">
                <span className="grow">
                  <span className="t-body block">{s.title}</span>
                  <span className="t-caption block">Sermon{s.reference_verse ? ` · ${s.reference_verse}` : ""}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function EventSection({ title, items, today, pastSection, added, onOpenEvent, pressedId, markPressed }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="t-overline section-label">{title}</h2>
      <ul className="list">
        {items.map((event) => (
          <li key={event.id}>
            <button type="button" className="list-row" data-pressed={pressedId === String(event.id) || undefined}
              onClick={() => { markPressed(event.id); onOpenEvent(event); }}>
              <DateStamp iso={event.date} tone={pastSection ? "past" : event.date === today ? "today" : undefined} />
              <span className="grow">
                <span className="row-title block">{event.title}</span>
                <span className="t-caption block">
                  {eventLabel(event, today)} · {formatTime(event.start_time)}{event.location ? ` · ${event.location}` : ""}
                </span>
                {added.includes(String(event.id)) && <span className="row-added block">In your events</span>}
              </span>
              <CaretRight size={18} className="chev" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function EventsTab({ profile, onOpenProfile, onOpenEvent, added = [] }) {
  const branchSlug = profile?.branchSlug ?? "";
  const reduced = useReducedMotionConfig();
  const [view, setView] = useState("list");
  const [day, setDay] = useState(() => todayIso());
  const [pressedId, markPressed] = usePressedRow();
  const events = useResource(branchSlug ? eventsResource(branchSlug) : null);
  const sermons = useResource(branchSlug ? sermonsResource(branchSlug) : null);

  useEffect(() => {
    // Fresh answers only: never reconcile against the saved offline copy.
    if (events.source === "api" && events.data?.events) {
      syncReminders(events.data.events, branchSlug, added);
    }
  }, [events.source, events.data, branchSlug, added]);

  if (!branchSlug) {
    return (
      <>
        <header className="screen-intro"><h1 className="t-display">Events</h1></header>
        <Notice kind="info" action={
          <button type="button" className="button button-primary notice-action" onClick={onOpenProfile}>Choose your branch</button>
        }>
          Choose your branch and the app will show your branch's events and reminders.
        </Notice>
      </>
    );
  }

  const today = todayIso();
  const { upcoming, past } = splitEvents(events.data?.events ?? [], today);
  const hasEvents = upcoming.length > 0 || past.length > 0;
  const loading = events.status === "loading" && !events.data;

  return (
    <>
      <header className="screen-intro">
        <h1 className="t-display">Events</h1>
        <p className="t-callout screen-lede">What's happening at your branch.</p>
      </header>
      <ViewSwitch value={view} onChange={setView} />

      {view === "list" && (
        <>
          <SavedNote entry={events} onRetry={events.refresh} />
          {loading && <div className="card home-card skeleton sk-card" aria-hidden="true" />}
          {!loading && !hasEvents && (
            <div className="card empty-card">
              <p className="t-callout">{events.source === "offline" ? "No internet right now, and no events saved yet." : "No events yet. They appear here when your branch adds them."}</p>
            </div>
          )}
          {!loading && hasEvents && (
            <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16, ease: "easeOut" }}>
              <EventSection title="Coming up" items={upcoming} today={today} added={added} onOpenEvent={onOpenEvent} pressedId={pressedId} markPressed={markPressed} />
              <EventSection title="Earlier" items={past} today={today} pastSection added={added} onOpenEvent={onOpenEvent} pressedId={pressedId} markPressed={markPressed} />
            </motion.div>
          )}
        </>
      )}

      {view === "calendar" && (
        <CalendarView
          events={events.data?.events ?? []}
          sermons={sermons.data?.sermons ?? []}
          added={added}
          day={day}
          onPickDay={setDay}
          onOpenEvent={onOpenEvent}
          pressedId={pressedId}
          markPressed={markPressed}
        />
      )}
    </>
  );
}
