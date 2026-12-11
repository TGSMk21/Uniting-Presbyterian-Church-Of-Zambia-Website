"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen, Building2, FileText, History, Image as ImageIcon, KeyRound, Layers, LayoutDashboard,
  CalendarDays, ClipboardCheck, FolderOpen, ListChecks, LogOut, Megaphone, Menu, MessageSquareText, Music, Network, UserPlus, Users, X,
} from "lucide-react";
import ThemeToggle from "@/components/UniversalComponents/theme-toggle";
import CrestLogo from "@/components/UniversalComponents/crest-logo";
import NotificationBell from "@/components/WorkspaceComponents/notification-bell";
import { activeHref } from "@/Utilities/dashboardNav.mjs";

const ICONS = {
  meetings: CalendarDays,
  deliverables: ClipboardCheck,
  checklists: ListChecks,
  documents: FolderOpen,
  structure: Network,
  overview: LayoutDashboard, messages: MessageSquareText, announcements: Megaphone, writings: BookOpen, content: Layers, media: ImageIcon,
  pages: FileText, staff: Users, requests: UserPlus, branches: Building2, history: History, hymns: Music,
};

// Shows a pending sidebar nav link as current with a small spinner after 300 ms (T15, U-39).
function NavLinkContent({ icon, label }) {
  const { pending } = useLinkStatus();
  const Icon = ICONS[icon];
  return (
    <>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>{label}</span>
      {pending && (
        <span className="dash-nav-pending" data-pending="true">
          <span className="dash-spinner" aria-hidden="true" />
          <span className="sr-only">Loading</span>
        </span>
      )}
    </>
  );
}

// The sidebar on computers, and a menu that slides in on phones (Task 7.3).
// The server decides which links each person gets; this only draws them.
export default function DashboardShell({ groups, person, signOut, notifications = null, children }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const menuBtnRef = useRef(null);
  const sidebarRef = useRef(null);

  const onNotifications = pathname === "/dashboard/notifications" || pathname.startsWith("/dashboard/notifications/");
  const active = onNotifications
    ? null
    : activeHref(pathname, groups.flatMap((group) => group.items.map((item) => item.href)));

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1023px)");
    const sync = () => setNarrow(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // The phone menu closes when a link in it is chosen, or on Escape / scrim tap.
  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => menuBtnRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    // Wait a frame: the menu is still hidden in this one, and a hidden link can't take focus.
    const frame = window.requestAnimationFrame(() => {
      sidebarRef.current?.querySelector(".dash-sidenav a")?.focus();
    });
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  return (
    <div className="dash-shell">
      <div className="dash-topbar">
        <Link href="/dashboard" className="dash-brand" prefetch={false}>
          <CrestLogo className="dash-crest" motto={false} />
          <span>UPCZ Staff</span>
        </Link>
        {notifications && (
          <NotificationBell unread={notifications.unread} current={onNotifications} className="ws-bell-top" />
        )}
        <button
          ref={menuBtnRef}
          type="button"
          className="dash-menu-button"
          aria-expanded={open}
          aria-controls="dash-sidebar"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          <span>{open ? "Close" : "Menu"}</span>
        </button>
      </div>

      <aside
        id="dash-sidebar"
        ref={sidebarRef}
        className="dash-sidebar"
        data-open={open || undefined}
        inert={narrow && !open ? true : undefined}
      >
        <div className="ws-sidebar-head">
          <Link href="/dashboard" className="dash-brand dash-brand-side" prefetch={false} onClick={() => close(false)}>
            <CrestLogo className="dash-crest" motto={false} />
            <span>
              <strong>UPCZ Staff</strong>
              <small>{person.place}</small>
            </span>
          </Link>
          {notifications && (
            <NotificationBell unread={notifications.unread} current={onNotifications} className="ws-bell-side" onClick={() => close(false)} />
          )}
        </div>
        <nav aria-label="Dashboard" className="dash-sidenav">
          {groups.map((group) => (
            <div key={group.label || "main"} className="dash-sidenav-group">
              {group.label && <p className="dash-sidenav-label">{group.label}</p>}
              <ul>
                {group.items.map(({ href, label, icon }) => (
                  <li key={href}>
                    <Link href={href} prefetch={false} aria-current={href === active ? "page" : undefined} onClick={() => close(false)}>
                      <NavLinkContent icon={icon} label={label} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="dash-sidebar-account">
          <p className="dash-sidebar-person">
            <strong>{person.name}</strong>
            <small>{person.role}</small>
          </p>
          <Link href="/dashboard/change-password" className="dash-sidebar-action" prefetch={false} onClick={() => close(false)}>
            <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" /> Your account
          </Link>
          <ThemeToggle className="dash-sidebar-action" withLabel iconSize={16} />
          <form action={signOut}>
            <button type="submit" className="dash-sidebar-action">
              <LogOut size={16} strokeWidth={1.75} aria-hidden="true" /> Sign out
            </button>
          </form>
        </div>
      </aside>
      {open && <button type="button" className="dash-scrim" aria-label="Close the menu" onClick={() => close(true)} />}

      <div className="dash-content">{children}</div>
    </div>
  );
}
