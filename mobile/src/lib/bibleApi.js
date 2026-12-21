// Free Use Bible API (bible.helloao.org) integration with on-device chapter caching.
// Works alongside any locally bundled offline Bibles from src/data/bible/index.js:
// bundled books load synchronously; API chapters fetch once and stay cached on the phone.
import { BOOKS } from "./bible.js";

export const HELLOAO_BASE = "https://bible.helloao.org/api";

export const CHAPTER_COUNTS = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4,
  "1SA": 31, "2SA": 24, "1KI": 22, "2KI": 25, "1CH": 29, "2CH": 36, EZR: 10, NEH: 13,
  EST: 10, JOB: 42, PSA: 150, PRO: 31, ECC: 12, SNG: 8, ISA: 66, JER: 52,
  LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3, AMO: 9, OBA: 1, JON: 4,
  MIC: 7, NAM: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14, MAL: 4,
  MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, "1CO": 16, "2CO": 13,
  GAL: 6, EPH: 6, PHP: 4, COL: 4, "1TH": 5, "2TH": 3, "1TI": 6, "2TI": 4,
  TIT: 3, PHM: 1, HEB: 13, JAS: 5, "1PE": 5, "2PE": 3, "1JN": 5, "2JN": 1,
  "3JN": 1, JUD: 1, REV: 22,
};

export const CHICHEWA_BOOK_NAMES = {
  GEN: "Genesis", EXO: "Eksodo", LEV: "Levitiko", NUM: "Numeri", DEU: "Deuteronomo",
  JOS: "Yoswa", JDG: "Oweruza", RUT: "Rute", "1SA": "1 Samueli", "2SA": "2 Samueli",
  "1KI": "1 Mafumu", "2KI": "2 Mafumu", "1CH": "1 Mbiri", "2CH": "2 Mbiri",
  EZR: "Ezara", NEH: "Nehemiya", EST: "Estere", JOB: "Yobu", PSA: "Masalimo",
  PRO: "Miyambo", ECC: "Mlaliki", SNG: "Nyimbo ya Solomoni", ISA: "Yesaya", JER: "Yeremiya",
  LAM: "Maliro", EZK: "Ezekieli", DAN: "Danieli", HOS: "Hoseya", JOL: "Yoweli",
  AMO: "Amosi", OBA: "Obadiya", JON: "Yona", MIC: "Mika", NAM: "Nahumu",
  HAB: "Habakuku", ZEP: "Zefaniya", HAG: "Hagai", ZEC: "Zekariya", MAL: "Malaki",
  MAT: "Mateyu", MRK: "Marko", LUK: "Luka", JHN: "Yohane", ACT: "Machitidwe a Atumwi",
  ROM: "Aroma", "1CO": "1 Akorinto", "2CO": "2 Akorinto", GAL: "Agalatiya", EPH: "Aefeso",
  PHP: "Afilipi", COL: "Akolose", "1TH": "1 Atesalonika", "2TH": "2 Atesalonika",
  "1TI": "1 Timoteyo", "2TI": "2 Timoteyo", TIT: "Tito", PHM: "Filemoni",
  HEB: "Ahebri", JAS: "Yakobo", "1PE": "1 Petro", "2PE": "2 Petro",
  "1JN": "1 Yohane", "2JN": "2 Yohane", "3JN": "3 Yohane", JUD: "Yuda", REV: "Chivumbulutso",
};

function makeBooks(names = null) {
  return BOOKS.map((b) => ({
    id: b.id,
    name: names?.[b.id] || b.en,
    chapters: CHAPTER_COUNTS[b.id],
  }));
}

export const REMOTE_BIBLES = [
  {
    code: "bsb",
    apiId: "BSB",
    name: "Berean Standard Bible",
    short: "BSB",
    tabLabel: "BSB",
    language: "en",
    attribution: "",
    books: makeBooks(),
  },
  {
    code: "kjv",
    apiId: "eng_kjv",
    name: "King James Version",
    short: "KJV",
    tabLabel: "KJV",
    language: "en",
    attribution: "",
    books: makeBooks(),
  },
  {
    code: "chewa",
    apiId: "nya_bib",
    name: "Mawu a Mulungu mu Chichewa Chalero",
    short: "Chichewa",
    tabLabel: "Chichewa",
    language: "chewa",
    attribution: "Biblica, Inc. (CC BY-SA 4.0)",
    books: makeBooks(CHICHEWA_BOOK_NAMES),
  },
];

// Bundled offline Bibles (added via scripts/bible.mjs) take precedence when sharing a code;
// remote Free Use Bible API translations fill in the rest.
export function mergeBibles(bundled, remote = REMOTE_BIBLES) {
  const local = Array.isArray(bundled) ? bundled : [];
  const api = Array.isArray(remote) ? remote : [];
  const seen = new Set(local.map((b) => b.code));
  return [...local, ...api.filter((b) => !seen.has(b.code))];
}

// Blob-store-safe key (lowercase letters, digits, dots and hyphens only).
export function chapterCacheKey(code, book, chapter) {
  const cleanCode = String(code ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const cleanBook = String(book ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `bible.${cleanCode}.${cleanBook}.${Number(chapter) || 1}`;
}

export function chapterUrl(apiId, book, chapter, base = HELLOAO_BASE) {
  return `${base.replace(/\/+$/, "")}/${encodeURIComponent(apiId)}/${encodeURIComponent(book)}/${Number(chapter)}.json`;
}

function joinParts(parts) {
  let out = "";
  for (const raw of parts) {
    const piece = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!piece) continue;
    if (!out) {
      out = piece;
    } else if (/^[,.;:?!)\]”’'»]/.test(piece) || /[([“‘«]$/.test(out)) {
      out += piece;
    } else {
      out += ` ${piece}`;
    }
  }
  return out;
}

function headingText(content) {
  if (!Array.isArray(content)) return "";
  const parts = [];
  for (const item of content) {
    if (typeof item === "string") parts.push(item);
    else if (item && typeof item.text === "string") parts.push(item.text);
  }
  return joinParts(parts);
}

/**
 * Converts a Free Use Bible API chapter payload into the app's BibleItem[] list:
 *   { h: string } for headings / Psalm superscriptions
 *   { v: string, t: string, p?: 1 } for verses (p: 1 starts a new paragraph)
 */
export function parseHelloAoChapter(payload) {
  const content = payload?.chapter?.content;
  if (!Array.isArray(content)) return [];
  const items = [];
  let breakNext = true;

  for (const node of content) {
    if (!node || typeof node !== "object") continue;
    if (node.type === "heading" || node.type === "hebrew_subtitle") {
      const h = headingText(node.content);
      if (h) {
        items.push({ h });
        breakNext = true;
      }
      continue;
    }
    if (node.type === "line_break") {
      breakNext = true;
      continue;
    }
    if (node.type === "verse" && node.number != null) {
      const pieces = [];
      const descriptive = [];
      for (const part of Array.isArray(node.content) ? node.content : []) {
        if (typeof part === "string") {
          pieces.push(part);
        } else if (part && typeof part === "object") {
          if (part.noteId != null) continue;
          if (part.lineBreak) continue;
          if (typeof part.text === "string") {
            if (part.descriptive && !pieces.length) descriptive.push(part.text);
            else pieces.push(part.text);
          }
        }
      }
      if (descriptive.length) {
        const sub = joinParts(descriptive);
        if (sub) {
          items.push({ h: sub });
          breakNext = true;
        }
      }
      const text = joinParts(pieces);
      if (!text) continue;
      const verse = { v: String(node.number), t: text };
      if (breakNext) verse.p = 1;
      breakNext = false;
      items.push(verse);
    }
  }
  return items;
}

function isValidItems(value) {
  return Array.isArray(value) && value.length > 0 && value.some((it) => it && it.v != null && typeof it.t === "string");
}

/**
 * Reads a chapter from bundled files if present, else memory cache, else on-device blob cache,
 * else Free Use Bible API (and caches it on-device for future offline reading).
 */
export async function loadBibleChapter({
  bible,
  book,
  chapter,
  blobs,
  fetcher = globalThis.fetch,
  memory,
  base = HELLOAO_BASE,
  timeoutMs = 10_000,
}) {
  if (!bible || !book || !chapter) return { items: null, source: "offline", error: "missing" };

  // 1. Local bundled offline Bible book.
  const localLoad = bible.load?.[book];
  if (typeof localLoad === "function") {
    try {
      const ch = localLoad()?.chapters?.[chapter - 1];
      if (isValidItems(ch)) return { items: ch, source: "bundled", error: null };
    } catch {
      // Fall through to remote if available.
    }
  }

  const key = chapterCacheKey(bible.code, book, chapter);

  // 2. In-memory cache (instant on chapter revisit).
  const mem = memory?.get(key);
  if (isValidItems(mem)) return { items: mem, source: "cache", error: null };

  // 3. On-device persistent cache (works offline).
  if (blobs) {
    try {
      const saved = await blobs.get(key);
      if (isValidItems(saved)) {
        memory?.set(key, saved);
        return { items: saved, source: "cache", error: null };
      }
    } catch {
      // Ignore corrupt/blocked cache and try network.
    }
  }

  // 4. Fetch from Free Use Bible API.
  if (!bible.apiId || typeof fetcher !== "function") {
    return { items: null, source: "offline", error: "offline" };
  }

  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetcher(chapterUrl(bible.apiId, book, chapter, base), controller ? { signal: controller.signal } : undefined);
    if (!res?.ok) return { items: null, source: "offline", error: "offline" };
    const payload = await res.json();
    const items = parseHelloAoChapter(payload);
    if (!isValidItems(items)) return { items: null, source: "offline", error: "empty" };
    memory?.set(key, items);
    if (blobs) {
      try {
        await blobs.set(key, items);
      } catch {
        // Storage full or blocked: still show the loaded chapter.
      }
    }
    return { items, source: "network", error: null };
  } catch {
    return { items: null, source: "offline", error: "offline" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
