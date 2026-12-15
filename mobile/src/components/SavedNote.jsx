// The one shared "offline / saved / waking up" line under a screen's heading.
// Renders one caption line, or nothing at all.
//
// It says what happened (no internet, or the server is having trouble), what
// is on screen, and what to do. "Check your internet" only when that is likely.
export function savedNoteText(entry) {
  if (!entry) return null;
  if (entry.status === "loading" && entry.error === "slow") {
    return "The church's server is waking up. This can take up to a minute the first time.";
  }
  const server = entry.error === "server";
  if (entry.source === "cache" && (entry.error === "unreachable" || server)) {
    return server
      ? "The church's server is having trouble, so this is what was saved on this phone. Try again in a few minutes."
      : "Couldn't reach the church's server, so this is what was saved on this phone. Check your internet connection.";
  }
  if (entry.source === "offline") {
    return server
      ? "The church's server is having trouble, and nothing is saved on this phone yet. Try again in a few minutes."
      : "Couldn't reach the church's server, and nothing is saved on this phone yet. Check your internet connection, then try again.";
  }
  return null;
}

export default function SavedNote({ entry, onRetry }) {
  const text = savedNoteText(entry);
  if (!text) return null;
  return (
    <p className="t-caption offline-note">
      {text}
      {entry.source === "offline" && onRetry && (
        <>
          {" "}
          <button type="button" className="button button-quiet notice-action" onClick={onRetry}>Try again</button>
        </>
      )}
    </p>
  );
}
