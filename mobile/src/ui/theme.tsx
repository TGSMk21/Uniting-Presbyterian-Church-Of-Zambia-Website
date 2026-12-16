// Theme and motion settings for every screen: light, dark or follow the phone; and
// reduce motion, from the phone's setting or the app's own switch.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { KEYS } from "../lib/storage.js";
import { readPref, resolveTheme, THEME_KEY } from "../lib/theme.js";
import { prefs, syncStorage } from "../platform/prefs";
import { palettes, type Palette, type Scheme } from "./tokens";

type ThemePref = "system" | "light" | "dark";
type ThemeValue = {
  scheme: Scheme;
  c: Palette;
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
  reduceMotion: boolean; // the phone's setting or the app's
  appReduceMotion: boolean;
  setAppReduceMotion: (on: boolean) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const phoneReduce = useReducedMotion();
  const [pref, setPrefState] = useState<ThemePref>(() => readPref(syncStorage) as ThemePref);
  const [appReduceMotion, setReduce] = useState(() => prefs.getSync(KEYS.reduceMotion) === "true");

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    void prefs.set(THEME_KEY, p);
  }, []);
  const setAppReduceMotion = useCallback((on: boolean) => {
    setReduce(on);
    void prefs.set(KEYS.reduceMotion, on ? "true" : "false");
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const scheme = resolveTheme(pref, system === "dark") as Scheme;
    return {
      scheme,
      c: palettes[scheme],
      pref,
      setPref,
      reduceMotion: phoneReduce || appReduceMotion,
      appReduceMotion,
      setAppReduceMotion,
    };
  }, [pref, system, phoneReduce, appReduceMotion, setPref, setAppReduceMotion]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme outside ThemeProvider");
  return value;
}
