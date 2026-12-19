// The one shared "offline / saved / waking up" line under a page's heading (T24).
// It says what happened (no internet, or the server is having trouble), what is on
// screen, and what to do. "Check your internet" only when that is likely.
import { t } from "./i18n/index.js";

export function savedNoteText(entry) {
  if (!entry) return null;
  if (entry.status === "loading" && entry.error === "slow") {
    return t("The church's server is waking up. This can take up to a minute the first time.");
  }
  const server = entry.error === "server";
  if (entry.source === "cache" && (entry.error === "unreachable" || server)) {
    return server
      ? t("The church's server is having trouble, so this is what was saved on this phone. Try again in a few minutes.")
      : t("Couldn't reach the church's server, so this is what was saved on this phone. Check your internet connection.");
  }
  if (entry.source === "offline") {
    return server
      ? t("The church's server is having trouble, and nothing is saved on this phone yet. Try again in a few minutes.")
      : t("Couldn't reach the church's server, and nothing is saved on this phone yet. Check your internet connection, then try again.");
  }
  return null;
}
