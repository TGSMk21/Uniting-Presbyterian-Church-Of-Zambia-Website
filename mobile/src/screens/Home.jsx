import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { ArrowsClockwise } from "@phosphor-icons/react/dist/csr/ArrowsClockwise";
import { HandCoins } from "@phosphor-icons/react/dist/csr/HandCoins";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import Notice from "../components/Notice.jsx";
import { partOfDay, pickGreetingSync } from "../lib/greeting.js";
import { seasonLine } from "../lib/season.js";
import { CrestEmboss, DateStamp, SermonThumb } from "../components/Marks.jsx";
import { homeSlots, timeAgo } from "../lib/home.js";
import { shareText } from "../lib/share.js";
import { eventsOnDate, formatDuration, formatTime, todayIso } from "../lib/events.js";
import { useForegroundRefresh } from "../lib/useContent.js";
import SavedNote from "../components/SavedNote.jsx";
import HeartButton from "../components/HeartButton.jsx";
import { isFaved, messageFavItem, verseFavItem } from "../lib/favourites.js";

const dayLabel = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

function UpdatedRow({ fetchedAt, source, onRefresh, refreshing }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="updated-row">
      <span className="t-caption">
        {source === "cache" ? "Saved on this phone · " : ""}
        {fetchedAt ? `Updated ${timeAgo(fetchedAt, now)}` : "Not updated yet"}
      </span>
      <button type="button" className="icon-button refresh-button" onClick={onRefresh}
        aria-label="Refresh" disabled={refreshing}>
        <ArrowsClockwise size={18} className={refreshing ? "spin" : ""} />
      </button>
    </div>
  );
}

function ShareButton({ title, text }) {
  const [state, setState] = useState(null);
  const onShare = async () => {
    const result = await shareText({ title, text });
    if (result === "copied" || result === "shared") {
      setState(result === "copied" ? "Copied" : "Shared");
      setTimeout(() => setState(null), 2000);
    }
  };
  return (
    <button type="button" className="share-button" onClick={onShare} aria-label={state ?? "Share"}>
      <ShareNetwork size={20} />
      {state && <span className="t-caption">{state}</span>}
    </button>
  );
}

function Greeting({ now, name, season }) {
  const part = partOfDay(now);
  // Chosen once per part of the day, straight from the clock, so it never flickers.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const greeting = useMemo(() => pickGreetingSync(now, name), [part, name]);
  return (
    <header className="home-head">
      <p className="home-date">
        <span>{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
        <span className="home-season">{season}</span>
      </p>
      <h1 className="t-display home-greeting">{greeting.salutation}</h1>
      {greeting.gloss && <p className="home-gloss">{greeting.gloss}</p>}
      <p className="home-blessing">{greeting.blessing}</p>
    </header>
  );
}

// Today's verse on the crest's navy, with the crest pressed faintly into the corner.
function VersePanel({ verse, faved, onToggleFav }) {
  return (
    <section className="verse-panel" aria-label="Today's verse">
      <CrestEmboss className="verse-emboss" />
      <p className="verse-rubric">Today's verse</p>
      <blockquote className="verse-text selectable">{verse.text}</blockquote>
      <div className="verse-foot">
        <span className="verse-ref">{verse.ref}</span>
        <span className="verse-actions">
          <ShareButton title={verse.ref} text={`${verse.text}\n${verse.ref}`} />
          <HeartButton active={faved} onToggle={onToggleFav} label="Save this verse" />
        </span>
      </div>
    </section>
  );
}

function SectionHead({ label, action, onAction }) {
  return (
    <div className="section-head">
      <h2 className="t-overline">{label}</h2>
      {action && <button type="button" className="see-all" onClick={onAction}>{action}</button>}
    </div>
  );
}

function TodayCard({ events, today, onOpen }) {
  const todays = eventsOnDate(events, today);
  if (!todays.length) return null;
  const first = todays[0];
  const more = todays.length - 1;
  return (
    <button type="button" className="home-flag" onClick={() => onOpen(first)}>
      <DateStamp iso={first.date} tone="today" />
      <span className="grow">
        <span className="t-overline">Today at your branch</span>
        <span className="flag-title block">{first.title}{more > 0 ? ` and ${more} more` : ""}</span>
        <span className="t-caption block">{formatTime(first.start_time)}{first.location ? ` · ${first.location}` : ""}</span>
      </span>
      <ArrowRight size={18} className="chev" />
    </button>
  );
}

function LiveCard({ live, onOpen }) {
  return (
    <button type="button" className="home-flag live-flag" onClick={() => onOpen(live)}>
      <SermonThumb videoId={live.video_id} live />
      <span className="grow">
        <span className="t-overline">Live now</span>
        <span className="flag-title block">{live.title}</span>
        <span className="t-caption block">Watch the service</span>
      </span>
      <ArrowRight size={18} className="chev" />
    </button>
  );
}

function MessageCard({ message, onOpen, faved, onToggleFav }) {
  return (
    <section className="home-section" aria-label="Daily message">
      <SectionHead label="Daily message" />
      <div className="message-teaser-wrap">
        <button type="button" className="message-teaser" onClick={() => onOpen(message)}>
          <motion.span layoutId={`message-title-${message.id}`} className="teaser-title">{message.title}</motion.span>
          {message.reference_verse && <span className="teaser-ref">{message.reference_verse}</span>}
          <span className="read-more">Read the message <ArrowRight size={14} /></span>
        </button>
        <HeartButton active={faved} onToggle={onToggleFav} label="Save this message" />
      </div>
    </section>
  );
}

// Giving with Mobile Money (docs/design/GIVING.md): a quiet card under the greeting.
function GiveCard({ onOpen }) {
  return (
    <button type="button" className="home-flag give-flag" onClick={onOpen}>
      <HandCoins size={28} weight="light" className="give-flag-icon" aria-hidden="true" />
      <span className="grow">
        <span className="t-overline">Give</span>
        <span className="flag-title block">Give your tithe or offering with Mobile Money</span>
      </span>
      <ArrowRight size={18} className="chev" />
    </button>
  );
}

function Skeletons() {
  return (
    <>
      <div className="skeleton sk-panel" aria-hidden="true" />
      <div className="skeleton sk-line" aria-hidden="true" />
      <div className="skeleton sk-line short" aria-hidden="true" />
    </>
  );
}

export default function HomeTab({ profile, home, onOpenProfile, onOpenGive, onOpenMessage, onOpenSermon, onOpenEvent, onSelectTab, favs, onToggleFav }) {
  const [now, setNow] = useState(() => new Date());
  useForegroundRefresh(useCallback(() => setNow(new Date()), []));
  const first = profile?.name?.trim().split(/\s+/)[0] ?? "";
  const season = seasonLine(now);
  const todayIsoLocal = todayIso(now);
  const { status, data, source, fetchedAt, pullRefresh } = home;

  if (!profile?.branchSlug) {
    return (
      <>
        <Greeting now={now} name={first} season={season} />
        {onOpenGive && <GiveCard onOpen={onOpenGive} />}
        <Notice kind="info" action={
          <button type="button" className="button button-primary notice-action" onClick={onOpenProfile}>
            Choose your branch
          </button>
        }>
          Choose your branch and the app will show your church's daily message, sermons and events.
        </Notice>
      </>
    );
  }

  const branchSlug = profile.branchSlug;
  const upcomingEvents = data?.events ?? [];
  const recentPast = upcomingEvents.length ? [] : (data?.recent_events ?? []).slice(0, 3);
  const previewEvents = upcomingEvents.length ? upcomingEvents : recentPast;
  const previewRecent = !upcomingEvents.length && recentPast.length > 0;
  const slots = homeSlots(data ? { ...data, events: previewEvents } : data);
  const loading = status === "loading" && !data;

  return (
    <>
      <Greeting now={now} name={first} season={season} />
      {onOpenGive && <GiveCard onOpen={onOpenGive} />}

      <SavedNote entry={home} onRetry={pullRefresh} />

      {loading && <Skeletons />}

      {!loading && slots.map((slot) => {
        if (slot === "greeting") return null;
        if (slot === "today-event") return <TodayCard key={slot} events={data.events} today={data.date} onOpen={onOpenEvent} />;
        if (slot === "live") return <LiveCard key={slot} live={data.live} onOpen={onOpenSermon} />;
        if (slot === "verse") return <VersePanel key={slot} verse={data.verse} faved={isFaved(favs, "verses", `${branchSlug}:${data.date}`)} onToggleFav={() => onToggleFav("verses", verseFavItem({ ...data.verse, date: data.date }, branchSlug))} />;
        if (slot === "message") return <MessageCard key={slot} message={data.daily_message} onOpen={onOpenMessage} faved={isFaved(favs, "messages", data.daily_message?.id)} onToggleFav={() => onToggleFav("messages", messageFavItem(data.daily_message, branchSlug))} />;
        if (slot === "sermons") {
          return (
            <section key={slot} className="home-section" aria-label="Latest sermons">
              <SectionHead label="Latest sermons" action="All sermons" onAction={() => onSelectTab("sermons")} />
              <ul className="list">
                {data.sermons.slice(0, 3).map((s) => (
                  <li key={s.id ?? s.video_id ?? s.title}>
                    <button type="button" className="list-row" onClick={() => onOpenSermon(s)}>
                      <SermonThumb videoId={s.video_id} live={s.is_live} />
                      <span className="grow">
                        <span className="row-title block">{s.title}</span>
                        <span className="t-caption block">
                          {[dayLabel(s.preached_at?.slice(0, 10)), formatDuration(s.duration)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        }
        if (slot === "events") {
          return (
            <section key={slot} className="home-section" aria-label={previewRecent ? "Recently at your branch" : "Coming up"}>
              <SectionHead label={previewRecent ? "Recently at your branch" : "Coming up"} action="All events" onAction={() => onSelectTab("events")} />
              <ul className="list">
                {previewEvents.slice(0, 3).map((e) => (
                  <li key={e.id}>
                    <button type="button" className="list-row" onClick={() => onOpenEvent(e)}>
                      <DateStamp iso={e.date} tone={e.date === todayIsoLocal ? "today" : previewRecent ? "past" : undefined} />
                      <span className="grow">
                        <span className="row-title block">{e.title}</span>
                        <span className="t-caption block">{[formatTime(e.start_time), e.location].filter(Boolean).join(" · ")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        }
        return null;
      })}

      <UpdatedRow fetchedAt={fetchedAt} source={source} onRefresh={pullRefresh} refreshing={status === "refreshing"} />
    </>
  );
}
