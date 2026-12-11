// Remembers the last control that had focus. Pages and sheets turn the tabs inert as soon
// as they're asked for, which drops focus to <body> while their code is still loading, so
// by the time they render, document.activeElement no longer says what opened them.
// App.jsx imports this at start-up, so it's listening before the first page opens.
let lastFocused = null;
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (event) => { lastFocused = event.target; }, true);
}

export function openerElement() {
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  return active && active !== document.body ? active : lastFocused;
}
