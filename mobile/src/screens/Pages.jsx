import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Bell } from "@phosphor-icons/react/dist/csr/Bell";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { DeviceMobile } from "@phosphor-icons/react/dist/csr/DeviceMobile";
import { Moon } from "@phosphor-icons/react/dist/csr/Moon";
import { SunHorizon } from "@phosphor-icons/react/dist/csr/SunHorizon";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { ArrowSquareOut } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import Page from "./Page.jsx";
import BranchPicker from "../components/BranchPicker.jsx";
import Sheet from "../components/Sheet.jsx";
import { loadBranches } from "../lib/api.js";
import { initialOf, profileErrors, profileFromForm } from "../lib/profile.js";
import { SPRING_SNAPPY } from "../lib/motion.js";
import { getPrefs } from "../lib/storage.js";
import { openExternally } from "../lib/links.js";
import { notificationPermission, notificationStatus } from "../lib/reminders.js";
import { useForegroundRefresh } from "../lib/useContent.js";
import { BATTERY_GUIDE, needsBatteryGuide } from "../lib/phoneMake.js";
import { KINDS, sectionLabel } from "../lib/favourites.js";
import { usePressedRow } from "../lib/usePressedRow.js";
import HeartButton from "../components/HeartButton.jsx";
import pkg from "../../package.json";

export const PRIVACY_POLICY_URL = import.meta.env?.VITE_PRIVACY_URL || "";
const SHOW_TEST_TOOLS = Boolean(import.meta.env?.DEV || import.meta.env?.VITE_SHOW_TEST_TOOLS === "1");

export function ProfilePage({ onBack, profile, onSave }) {
  const prefs = useRef(getPrefs()).current;
  const [draft, setDraft] = useState(profile);
  const [branchState, setBranchState] = useState({ status: "loading", branches: [], source: "api" });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const result = await loadBranches({ prefs });
    setBranchState({ status: "ready", ...result });
  }, [prefs]);
  useEffect(() => {
    load();
  }, [load]);

  const [lastProfile, setLastProfile] = useState(profile);
  if (lastProfile !== profile) {
    setLastProfile(profile);
    setDraft(profile);
  }

  const changed = useMemo(
    () => JSON.stringify(profileFromForm(draft)) !== JSON.stringify(profileFromForm(profile)),
    [draft, profile],
  );

  const save = () => {
    const next = profileFromForm(draft);
    const errors = profileErrors(next);
    if (errors.email) {
      setError(errors.email);
      return;
    }
    onSave(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <Page title="Your profile" onBack={onBack}>
      <div className="profile-head">
        <span className="avatar avatar-big" aria-hidden="true">{initialOf(draft.name) || "?"}</span>
        <p className="t-callout">Your name and email stay on this phone. The app only uses your branch to fetch its news.</p>
      </div>

      <div className="form">
        <label className="field">
          <span className="field-label">Your name</span>
          <input className="input" type="text" autoComplete="name" value={draft.name}
            onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))} />
        </label>
        <BranchPicker
          status={branchState.status}
          branches={branchState.branches}
          source={branchState.source}
          onRetry={load}
          value={draft.branchSlug}
          onChange={(slug) => setDraft((d) => ({ ...d, branchSlug: slug }))}
        />
        <label className="field">
          <span className="field-label">Email <span className="field-optional">(optional)</span></span>
          <input className="input" type="email" autoComplete="email" value={draft.email}
            onChange={(event) => { setDraft((d) => ({ ...d, email: event.target.value })); setError(null); }} />
          {error && <span className="field-error" role="alert">{error}</span>}
        </label>
      </div>

      <div className="form-actions">
        <button type="button" className="button button-primary" onClick={save} disabled={!changed}>
          {saved ? "Saved" : "Save changes"}
        </button>
      </div>
    </Page>
  );
}

export function FavouritesPage({ onBack, favs, onToggleFav, onCheckStale, onOpenMessage, onOpenSermon, onOpenHymn, onOpenVerse }) {
  const [pressedId, markPressed] = usePressedRow();

  useEffect(() => {
    onCheckStale?.();
  }, [onCheckStale]);

  const openers = {
    messages: (item) => onOpenMessage(item.snapshot ?? item),
    verses: (item) => onOpenVerse(item.snapshot ?? item),
    sermons: (item) => onOpenSermon(item.snapshot ?? item),
    hymns: (item) => onOpenHymn(item.snapshot ?? item),
  };
  const emptyWords = {
    messages: "Tap the heart on today's message to keep it here.",
    verses: "Tap the heart on the daily verse to keep it here.",
    sermons: "Tap the heart on any sermon to keep it here.",
    hymns: "Tap the heart on any hymn to keep it here.",
  };

  return (
    <Page title="Favourites" onBack={onBack}>
      <p className="t-callout screen-lede">What you've kept. Favourites are saved on this phone only, so they work offline.</p>
      {KINDS.map((kind) => {
        const items = favs[kind] ?? [];
        return (
          <section key={kind} aria-label={sectionLabel(kind)}>
            <h2 className="t-overline section-label">{sectionLabel(kind)}</h2>
            {items.length === 0 ? (
              <div className="card empty-card"><p className="t-callout">{emptyWords[kind]}</p></div>
            ) : (
              <ul className="list">
                {items.map((item) => {
                  const key = `${kind}-${item.id}`;
                  return (
                    <li key={key} className="row-with-action">
                      <button type="button" className="list-row" data-pressed={pressedId === key || undefined}
                        onClick={() => { markPressed(key); openers[kind](item); }}>
                        <span className="grow">
                          <span className="row-title block">{item.title}</span>
                          <span className="t-caption block">
                            {item.sub}{item.stale ? " · No longer listed by your branch" : ""}
                          </span>
                        </span>
                      </button>
                      <HeartButton active onToggle={() => onToggleFav(kind, item)} label={`Remove ${item.title}`} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </Page>
  );
}

const THEMES = [
  { value: "system", label: "Phone", Icon: DeviceMobile },
  { value: "light", label: "Light", Icon: SunHorizon },
  { value: "dark", label: "Dark", Icon: Moon },
];

const NOTIFICATION_WORDS = {
  granted: "Allowed",
  prompt: "Not asked yet. Tap to allow: you'll get a reminder the evening before and the morning of an event you add.",
  denied: "Turned off. To get reminders, allow notifications for UPCZ in your phone's settings.",
  web: "Reminders work in the app on your phone.",
  unavailable: "Reminders work in the app on your phone.",
  loading: "Checking...",
};

export function SettingsPage({ onBack, theme, reduceMotion, onToggleReduceMotion, onOpen, onDeleteMyInfo }) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const keepBtnRef = useRef(null);
  const [notif, setNotif] = useState("loading");
  const refreshNotif = useCallback(() => {
    notificationStatus().then(setNotif);
  }, []);
  useEffect(refreshNotif, [refreshNotif]);
  useForegroundRefresh(refreshNotif);

  return (
    <Page title="Settings" onBack={onBack}>
      <h2 className="t-overline section-label">Appearance</h2>
      <div className="segmented" role="radiogroup" aria-label="Theme">
        {THEMES.map(({ value, label, Icon }) => {
          const on = theme.pref === value;
          return (
            <button key={value} type="button" role="radio" aria-checked={on} className="segment"
              onClick={() => theme.setPref(value)}>
              {on && <motion.span layoutId="segment-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
              <Icon size={20} weight={on ? "fill" : "regular"} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      <p className="t-callout setting-note">
        {theme.pref === "system" ? "Follows your phone's light or dark setting." : `Always ${theme.pref}.`}
      </p>

      <h2 className="t-overline section-label">Motion</h2>
      <ul className="list">
        <li>
          <button type="button" className="list-row" role="switch" aria-checked={reduceMotion}
            onClick={() => onToggleReduceMotion(!reduceMotion)}>
            <span className="grow">
              <span className="t-body">Reduce motion</span>
              <span className="t-callout block">Gentle fades instead of movement</span>
            </span>
            <span className={`switch ${reduceMotion ? "switch-on" : ""}`} aria-hidden="true"><span className="switch-knob" /></span>
          </button>
        </li>
      </ul>

      <h2 className="t-overline section-label">Notifications</h2>
      <ul className="list">
        <li>
          {notif === "prompt" ? (
            <button type="button" className="list-row"
              onClick={async () => {
                await notificationPermission();
                setNotif(await notificationStatus());
              }}>
              <Bell size={20} className="row-icon" aria-hidden="true" />
              <span className="grow">
                <span className="t-body">Event reminders</span>
                <span className="t-callout block">{NOTIFICATION_WORDS[notif] ?? notif}</span>
              </span>
            </button>
          ) : (
            <div className="list-row static">
              <Bell size={20} className="row-icon" aria-hidden="true" />
              <span className="grow">
                <span className="t-body">Event reminders</span>
                <span className="t-callout block">{NOTIFICATION_WORDS[notif] ?? notif}</span>
              </span>
            </div>
          )}
        </li>
      </ul>
      {needsBatteryGuide() && <p className="t-callout setting-note battery-guide">{BATTERY_GUIDE}</p>}

      {SHOW_TEST_TOOLS && (
        <>
          <h2 className="t-overline section-label">Testing</h2>
          <ul className="list">
            <li>
              <button type="button" className="list-row" onClick={() => onOpen("motion-lab")}>
                <span className="grow">
                  <span className="t-body">Smoothness test</span>
                  <span className="t-callout block">Animations to check on this phone</span>
                </span>
                <CaretRight size={18} className="chev" />
              </button>
            </li>
          </ul>
        </>
      )}

      <h2 className="t-overline section-label">About</h2>
      <ul className="list">
        <li className="list-row static">
          <span className="grow">
            <span className="t-body">UPCZ app</span>
            <span className="t-caption block">Version {import.meta.env.VITE_APP_VERSION || pkg.version}</span>
          </span>
        </li>
        {PRIVACY_POLICY_URL ? (
          <li>
            <button type="button" className="list-row" onClick={() => openExternally(PRIVACY_POLICY_URL)}>
              <span className="grow"><span className="t-body">Privacy policy</span></span>
              <ArrowSquareOut size={18} className="chev" />
            </button>
          </li>
        ) : (
          <li className="list-row static">
            <span className="grow">
              <span className="t-body">Privacy policy</span>
              <span className="t-callout block">Published on the church's website with the app's release</span>
            </span>
          </li>
        )}
      </ul>
      <p className="t-callout setting-note">The Bible verses under the greeting are from the King James Version.</p>

      <h2 className="t-overline section-label">Your data</h2>
      <ul className="list">
        <li>
          <button type="button" className="list-row danger" onClick={() => setDeleteOpen(true)}>
            <Trash size={20} className="row-icon" aria-hidden="true" />
            <span className="grow">
              <span className="t-body">Delete my information from this phone</span>
              <span className="t-callout block">Your name, branch, email, favourites, added events, reminders and saved content. Events you put in your phone's calendar stay there.</span>
            </span>
          </button>
        </li>
      </ul>

      {typeof document !== "undefined" && createPortal(
        <Sheet
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          title="Delete everything on this phone?"
          initialFocusRef={keepBtnRef}
        >
          <p className="t-body sheet-para">
            Your name, branch, email, favourites, added events, reminders and saved content will be removed. Events you put in your phone's calendar stay there.
          </p>
          <div className="sheet-actions">
            <button
              ref={keepBtnRef}
              type="button"
              className="button button-quiet"
              onClick={() => setDeleteOpen(false)}
            >
              Keep my information
            </button>
            <button
              type="button"
              className="button button-danger"
              onClick={() => {
                setDeleteOpen(false);
                onDeleteMyInfo();
              }}
            >
              Delete
            </button>
          </div>
        </Sheet>,
        document.body,
      )}
    </Page>
  );
}
