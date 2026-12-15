"use client";

import Link from "next/link";

// The public site's crash page (T24), in place of Next's "Application error"
// text. It says what happened, offers a way on, and gives the reference Next
// logs on the server with the full details, so the church office can find them.
export default function SiteError({ error, retry }) {
  const reference = typeof error?.digest === "string" ? error.digest : "";
  return (
    <main className="nat-notfound" role="alert">
      <div className="nat-notfound-inner">
        <span className="nat-eyebrow">Something went wrong</span>
        <h1 className="nat-h1" style={{ fontSize: "clamp(2.2rem, 4.5vw, 3.4rem)" }}>
          This page couldn&apos;t be <em>shown.</em>
        </h1>
        <p className="nat-lede">
          Please try again in a moment. If it keeps happening, let the church office know
          {reference ? <> and give them this reference: <strong>{reference}</strong></> : null}.
        </p>
        <div className="nat-hero-actions" style={{ justifyContent: "center" }}>
          <button type="button" className="btn-primary" onClick={() => retry()}>Try again</button>
          <Link href="/?all=1" className="nat-link-quiet">Back to home</Link>
          <Link href="/contact" className="nat-link-quiet">
            Contact the church office <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
