// Light, dark and follow-the-phone.
export const THEME_KEY = "upcz.theme";
export const THEME_PREFS = ["system", "light", "dark"];
// The paper each theme starts on: the splash, the window and the system bars use it too.
export const THEME_COLORS = { light: "#F6F3ED", dark: "#1B1A17" };

export function readPref(storage) {
  try {
    const value = storage.getItem(THEME_KEY);
    return THEME_PREFS.includes(value) ? value : "system";
  } catch {
    return "system";
  }
}

export function resolveTheme(pref, systemDark) {
  if (pref === "light" || pref === "dark") return pref;
  return systemDark ? "dark" : "light";
}
