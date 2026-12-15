"use client";

// A full reload, because Next's reset() only re-renders and wouldn't ask the API again.
// The reference matches the full details in the server's logs (T24).
export default function DashboardError({ error }) {
  const reference = typeof error?.digest === "string" ? error.digest : "";
  return (
    <main className="dash-center">
      <div className="dash-card" role="alert">
        <h1 className="dash-title">We can&apos;t reach the dashboard right now</h1>
        <p className="dash-text">
          You haven&apos;t been signed out and nothing has been lost. Please try again in a moment.
        </p>
        <p className="dash-text">
          If it keeps happening, tell the church office
          {reference ? <> this reference: <strong>{reference}</strong></> : null}.
        </p>
        <button type="button" className="btn-primary dash-submit" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    </main>
  );
}
