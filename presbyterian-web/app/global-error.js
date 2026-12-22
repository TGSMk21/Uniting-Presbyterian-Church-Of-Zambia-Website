"use client";

import Link from "next/link";

// The last resort, when even the site's layout fails (T24). It renders its own
// page without the site's styles, so the few it needs are here.
const STYLE = `
  :root { color-scheme: light dark; --bg: #faf6ee; --text: #2d2d2d; --heading: #182868; --button: #182868; --button-text: #ffffff; }
  @media (prefers-color-scheme: dark) { :root { --bg: #10141c; --text: #e8e4dc; --heading: #e8e4dc; --button: #e8e4dc; --button-text: #10141c; } }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--text);
         font: 17px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; padding: 24px 16px; box-sizing: border-box; }
  main { max-width: 34rem; text-align: center; }
  h1 { color: var(--heading); font: 700 1.9rem/1.15 -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, "Segoe UI", sans-serif; letter-spacing: -0.025em; margin: 0 0 12px; }
  p { margin: 0 0 20px; }
  .actions { display: flex; gap: 16px; justify-content: center; align-items: center; flex-wrap: wrap; }
  button { background: var(--button); color: var(--button-text); border: 0; border-radius: 999px; padding: 12px 22px; font: inherit; cursor: pointer; }
  a { color: var(--heading); }
`;

export default function GlobalError({ error, retry }) {
  const reference = typeof error?.digest === "string" ? error.digest : "";
  return (
    <html lang="en">
      <head>
        <title>Uniting Presbyterian Church in Zambia</title>
        <style>{STYLE}</style>
      </head>
      <body>
        <main role="alert">
          <h1>This page couldn&apos;t be shown</h1>
          <p>
            Please try again in a moment. If it keeps happening, let the church office know
            {reference ? <> and give them this reference: <strong>{reference}</strong></> : null}.
          </p>
          <div className="actions">
            <button type="button" onClick={() => retry()}>Try again</button>
            <Link href="/">Back to home</Link>
          </div>
        </main>
      </body>
    </html>
  );
}
