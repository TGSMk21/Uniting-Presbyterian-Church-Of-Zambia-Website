// Where the member is reading (T39): which Bible, book and chapter, kept on the phone so the
// Bible tab opens where they left off. The texts come with the app (src/data/bible).
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { BIBLE_KEY, pickBible, placeIn } from "../lib/bible.js";
import { BIBLES as RAW } from "../data/bible/index.js";
import { prefs } from "../platform/prefs";
import { useLanguage } from "./language";

export type BibleItem = { v?: string; t?: string; p?: 1; h?: string };
export type BibleBook = { id: string; name: string; chapters: number };
export type Bible = {
  code: string;
  name: string;
  short: string;
  language: string;
  books: BibleBook[];
  load: Record<string, () => { chapters: BibleItem[][] }>;
};
export type Place = { book: string; chapter: number };

export const BIBLES = RAW as unknown as Bible[];

type Saved = { code?: string; book?: string; chapter?: number };
type BibleValue = {
  bibles: Bible[];
  bible: Bible | null;
  place: Place | null;
  go: (place: Place) => void;
  chooseBible: (code: string) => void;
};

const BibleContext = createContext<BibleValue | null>(null);

function readSaved(): Saved {
  try {
    return JSON.parse(prefs.getSync(BIBLE_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export function BibleProvider({ children }: { children: ReactNode }) {
  const { lang } = useLanguage();
  const [saved, setSaved] = useState<Saved>(readSaved);
  const bible = useMemo(() => pickBible(BIBLES, saved, lang) as Bible | null, [saved, lang]);
  const place = useMemo(() => placeIn(bible, saved) as Place | null, [bible, saved]);

  const save = useCallback((next: Saved) => {
    setSaved(next);
    void prefs.set(BIBLE_KEY, JSON.stringify(next));
  }, []);

  const go = useCallback((p: Place) => save({ code: bible?.code, book: p.book, chapter: p.chapter }), [bible, save]);
  const chooseBible = useCallback((code: string) => save({ ...saved, code }), [saved, save]);

  const value = useMemo(() => ({ bibles: BIBLES, bible, place, go, chooseBible }), [bible, place, go, chooseBible]);
  return <BibleContext.Provider value={value}>{children}</BibleContext.Provider>;
}

export function useBible() {
  const value = useContext(BibleContext);
  if (!value) throw new Error("useBible outside BibleProvider");
  return value;
}

// One chapter's verses and headings, or null when the book is not in this Bible.
export function chapterOf(bible: Bible | null, place: Place | null): BibleItem[] | null {
  if (!bible || !place) return null;
  const load = bible.load[place.book];
  if (!load) return null;
  try {
    return load().chapters[place.chapter - 1] ?? null;
  } catch {
    return null;
  }
}
