// The app's frame: the top bar (the crest and congregation, favourites, settings, profile)
// and the five-tab bar. Labels are always shown, so nothing is hidden. The selected tab is
// marked by a red ribbon, like the bookmark sewn into a Bible, that slides between tabs.
import { motion } from "motion/react";
import { BookOpenText } from "@phosphor-icons/react/dist/csr/BookOpenText";
import { CalendarDots } from "@phosphor-icons/react/dist/csr/CalendarDots";
import { GearSix } from "@phosphor-icons/react/dist/csr/GearSix";
import { Heart } from "@phosphor-icons/react/dist/csr/Heart";
import { House } from "@phosphor-icons/react/dist/csr/House";
import { MegaphoneSimple } from "@phosphor-icons/react/dist/csr/MegaphoneSimple";
import { MusicNotes } from "@phosphor-icons/react/dist/csr/MusicNotes";
import { User } from "@phosphor-icons/react/dist/csr/User";
import Crest from "./Crest.jsx";
import { TABS } from "../lib/navigation.js";
import { SPRING_TAB } from "../lib/motion.js";

const TAB_ICONS = {
  home: House, events: CalendarDots, sermons: BookOpenText, hymns: MusicNotes, announcements: MegaphoneSimple,
};

export function TopBar({ title, scrolled, initial, branchName, onProfile, onFavourites, onSettings }) {
  return (
    <header className="top-bar" data-scrolled={scrolled || undefined}>
      <div className="brand">
        <span className="brand-seal" aria-hidden="true"><Crest height={26} label="" /></span>
        <span className="brand-words">
          <span className="brand-lines" aria-hidden={scrolled || undefined}>
            <span className="brand-name">UPCZ</span>
            <span className="brand-branch">{branchName || "Uniting Presbyterian Church"}</span>
          </span>
          <span className="top-bar-title" aria-hidden={!scrolled}>{title}</span>
        </span>
      </div>
      <div className="top-bar-actions">
        <button type="button" className="icon-button" onClick={onFavourites} aria-label="Favourites">
          <Heart size={22} />
        </button>
        <button type="button" className="icon-button" onClick={onSettings} aria-label="Settings">
          <GearSix size={22} />
        </button>
        <button type="button" className="icon-button avatar-button" onClick={onProfile} aria-label="Your profile">
          <span className="avatar" aria-hidden="true">{initial || <User size={16} weight="bold" />}</span>
        </button>
      </div>
    </header>
  );
}

export function TabBar({ active, onSelect, badges = {} }) {
  return (
    <nav className="tab-bar" aria-label="Main">
      {TABS.map(({ id, label }) => {
        const Icon = TAB_ICONS[id];
        const on = id === active;
        const count = badges[id] ?? 0;
        return (
          <button key={id} type="button" className="tab" aria-current={on ? "page" : undefined}
            onClick={() => onSelect(id)}>
            {on && <motion.span layoutId="tab-ribbon" className="tab-ribbon" transition={SPRING_TAB} aria-hidden="true" />}
            <span className="tab-icon">
              <Icon size={24} weight={on ? "fill" : "regular"} />
              {count > 0 && (
                <span className="tab-badge" aria-label={`${count} new`}>{count > 9 ? "9+" : count}</span>
              )}
            </span>
            <span className="tab-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
