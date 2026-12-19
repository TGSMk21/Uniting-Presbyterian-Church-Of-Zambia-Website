// The language the app speaks (T38), read from the phone's saved settings before the first
// frame. Every screen that shows words calls useT(), so choosing a language redraws it at once.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { LANGUAGE_KEY, setLanguage, translate } from "../lib/i18n/index.js";
import { prefs } from "../platform/prefs";

type Vars = Record<string, string | number>;
type LanguageValue = {
  lang: string;
  chosen: boolean;
  choose: (code: string) => Promise<void>;
  t: (text: string, vars?: Vars) => string;
};

const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => {
    const saved = prefs.getSync(LANGUAGE_KEY);
    return { lang: setLanguage(saved), chosen: saved != null };
  });

  const choose = useCallback(async (code: string) => {
    const lang = setLanguage(code);
    setState({ lang, chosen: true });
    await prefs.set(LANGUAGE_KEY, lang);
  }, []);

  const value = useMemo<LanguageValue>(() => {
    // A new function for each language, so anything that uses it draws again.
    const t = (text: string, vars?: Vars) => translate(state.lang, text, vars);
    return { ...state, choose, t };
  }, [state, choose]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage outside LanguageProvider");
  return value;
}

/** The translate function for the current language. */
export function useT() {
  return useLanguage().t;
}
