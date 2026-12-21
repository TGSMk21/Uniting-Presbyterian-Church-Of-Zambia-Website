// Where the member is reading (T39): which Bible, book and chapter, kept on the phone so the
// Bible tab opens where they left off. Bundled offline Bibles (src/data/bible) and Free Use
// Bible API translations (bible.helloao.org, cached on the phone as chapters are read) work
// side by side.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BIBLE_KEY, pickBible, placeIn } from "../lib/bible.js";
import { chapterCacheKey, loadBibleChapter, mergeBibles, REMOTE_BIBLES } from "../lib/bibleApi.js";
import { BIBLES as RAW } from "../data/bible/index.js";
import { prefs } from "../platform/prefs";
import { appBlobs } from "../platform/store";
import { useLanguage } from "./language";

export type BibleItem = { v?: string; t?: string; p?: 1; h?: string };
export type BibleBook = { id: string; name: string; chapters: number };
export type Bible = {
  code: string;
  apiId?: string;
  name: string;
  short: string;
  tabLabel?: string;
  language: string;
  attribution?: string;
  books: BibleBook[];
  load?: Record<string, () => { chapters: BibleItem[][] }>;
};
export type Place = { book: string; chapter: number };

export const BIBLES = mergeBibles(RAW, REMOTE_BIBLES) as unknown as Bible[];

const chapterMemory = new Map<string, BibleItem[]>();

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

// Synchronous read when bundled or already in memory; null if it must be fetched or read from disk.
export function chapterOf(bible: Bible | null, place: Place | null): BibleItem[] | null {
  if (!bible || !place) return null;
  const load = bible.load?.[place.book];
  if (load) {
    try {
      const ch = load().chapters[place.chapter - 1];
      if (ch) return ch;
    } catch {
      // Fall through to memory cache.
    }
  }
  return chapterMemory.get(chapterCacheKey(bible.code, place.book, place.chapter)) ?? null;
}

type ChapterState = {
  items: BibleItem[];
  status: "loading" | "ready" | "offline";
  source: "bundled" | "cache" | "network" | "offline";
};

// Loads a chapter synchronously from bundle/memory when ready, or asynchronously from disk
// cache / Free Use Bible API. Intended for a keyed reader so chapter changes start fresh.
export function useBibleChapter(bible: Bible, place: Place) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ChapterState>(() => {
    const instant = chapterOf(bible, place);
    if (instant) return { items: instant, status: "ready", source: bible.load?.[place.book] ? "bundled" : "cache" };
    return { items: [], status: "loading", source: "cache" };
  });

  useEffect(() => {
    if (state.status !== "loading") return;
    let alive = true;
    void loadBibleChapter({
      bible,
      book: place.book,
      chapter: place.chapter,
      blobs: appBlobs,
      memory: chapterMemory,
    }).then((res) => {
      if (!alive) return;
      if (res.items) {
        setState({ items: res.items as BibleItem[], status: "ready", source: res.source as ChapterState["source"] });
      } else {
        setState({ items: [], status: "offline", source: "offline" });
      }
    });
    return () => {
      alive = false;
    };
  }, [bible, place.book, place.chapter, attempt, state.status]);

  const retry = useCallback(() => {
    setState({ items: [], status: "loading", source: "cache" });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}

