'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import ThemeToggle from "./theme-toggle";
import CrestLogo from "./crest-logo";

export default function NavClient({ brand, links }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggleRef = useRef(null);
  const drawerRef = useRef(null);

  const isActive = (href) => pathname === href;

  const closeDrawer = useCallback((restoreFocus = false) => {
    setDrawerOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => toggleRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    if (!drawerOpen) return () => { document.body.style.overflow = ""; };

    // Wait a frame: the drawer is still hidden in this one, and a hidden link can't take focus.
    const frame = window.requestAnimationFrame(() => {
      drawerRef.current?.querySelector(".drawer-links a")?.focus();
    });

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, closeDrawer]);

  return (
    <>
      <nav className="nav">
        <div className="nav-inner">
          <Link href={brand.href} className="nav-brand">
            <CrestLogo src={brand.logo} srcset={brand.logoSrcset} className="nav-crest" />
            <div className="nav-title">
              {brand.name}
              {brand.sub && <span>{brand.sub}</span>}
            </div>
          </Link>

          <ul className="nav-links">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className={isActive(l.href) ? "active" : ""}
                  aria-current={isActive(l.href) ? "page" : undefined}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="nav-actions">
            <ThemeToggle />
            <button
              ref={toggleRef}
              type="button"
              className="nav-toggle"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              aria-controls="site-drawer"
            >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
            </button>
          </div>
        </div>
      </nav>

      <div
        className={`drawer-overlay ${drawerOpen ? "open" : ""}`}
        aria-hidden="true"
        onClick={() => closeDrawer(true)}
      />
      <aside
        id="site-drawer"
        ref={drawerRef}
        className={`drawer ${drawerOpen ? "open" : ""}`}
        inert={!drawerOpen || undefined}
      >
        <div className="drawer-header">
          <Link href={brand.href} className="nav-brand" onClick={() => closeDrawer(false)}>
            {/* The menu is always navy, so the crest's motto is white here. */}
            <CrestLogo src={brand.logo} srcset={brand.logoSrcset} className="drawer-crest" />
            <div className="nav-title" style={{ color: "white" }}>
              {brand.name}
              {brand.sub && <span style={{ color: "rgba(255,255,255,0.6)" }}>{brand.sub}</span>}
            </div>
          </Link>
          <button type="button" className="drawer-close" onClick={() => closeDrawer(true)} aria-label="Close menu">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <ul className="drawer-links">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={isActive(l.href) ? "page" : undefined}
                onClick={() => closeDrawer(false)}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <ThemeToggle className="drawer-theme" withLabel />
      </aside>
    </>
  );
}
