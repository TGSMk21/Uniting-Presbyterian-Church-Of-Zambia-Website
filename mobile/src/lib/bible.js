// The Bible (T39): the books in order, where the member is reading, finding a book, verse
// references for sharing, and reading the files the church supplies (USFM, or a spreadsheet
// saved as CSV) into the app's own small format. The texts themselves live in
// src/data/bible/, written by scripts/bible.mjs; see docs/tasks/T39-bible-and-events.md.

export const BIBLE_KEY = "upcz.bible";

// The 66 books with their standard (USFM) codes and English names.
export const BOOKS = [
  ["GEN", "Genesis"], ["EXO", "Exodus"], ["LEV", "Leviticus"], ["NUM", "Numbers"], ["DEU", "Deuteronomy"],
  ["JOS", "Joshua"], ["JDG", "Judges"], ["RUT", "Ruth"], ["1SA", "1 Samuel"], ["2SA", "2 Samuel"],
  ["1KI", "1 Kings"], ["2KI", "2 Kings"], ["1CH", "1 Chronicles"], ["2CH", "2 Chronicles"], ["EZR", "Ezra"],
  ["NEH", "Nehemiah"], ["EST", "Esther"], ["JOB", "Job"], ["PSA", "Psalms"], ["PRO", "Proverbs"],
  ["ECC", "Ecclesiastes"], ["SNG", "Song of Songs"], ["ISA", "Isaiah"], ["JER", "Jeremiah"], ["LAM", "Lamentations"],
  ["EZK", "Ezekiel"], ["DAN", "Daniel"], ["HOS", "Hosea"], ["JOL", "Joel"], ["AMO", "Amos"],
  ["OBA", "Obadiah"], ["JON", "Jonah"], ["MIC", "Micah"], ["NAM", "Nahum"], ["HAB", "Habakkuk"],
  ["ZEP", "Zephaniah"], ["HAG", "Haggai"], ["ZEC", "Zechariah"], ["MAL", "Malachi"],
  ["MAT", "Matthew"], ["MRK", "Mark"], ["LUK", "Luke"], ["JHN", "John"], ["ACT", "Acts"],
  ["ROM", "Romans"], ["1CO", "1 Corinthians"], ["2CO", "2 Corinthians"], ["GAL", "Galatians"], ["EPH", "Ephesians"],
  ["PHP", "Philippians"], ["COL", "Colossians"], ["1TH", "1 Thessalonians"], ["2TH", "2 Thessalonians"], ["1TI", "1 Timothy"],
  ["2TI", "2 Timothy"], ["TIT", "Titus"], ["PHM", "Philemon"], ["HEB", "Hebrews"], ["JAS", "James"],
  ["1PE", "1 Peter"], ["2PE", "2 Peter"], ["1JN", "1 John"], ["2JN", "2 John"], ["3JN", "3 John"],
  ["JUD", "Jude"], ["REV", "Revelation"],
].map(([id, en], i) => ({ id, en, order: i, testament: i < 39 ? "old" : "new" }));

const BY_ID = new Map(BOOKS.map((b) => [b.id, b]));

export function bookInfo(id) {
  return BY_ID.get(String(id ?? "").toUpperCase()) ?? null;
}

// Other spellings a spreadsheet might use for a book, so "Psalm" or "Song of Solomon" work.
const ALIASES = { PSALM: "PSA", "SONG OF SOLOMON": "SNG", "SONG OF SONGS": "SNG", "REVELATIONS": "REV", "CANTICLES": "SNG" };

// A book code from a code or an English name ("JHN", "John", "1 Kings", "I Kings").
export function bookId(value) {
  const raw = String(value ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!raw) return null;
  if (BY_ID.has(raw)) return raw;
  const roman = raw.replace(/^III /, "3 ").replace(/^II /, "2 ").replace(/^I /, "1 ");
  if (ALIASES[roman]) return ALIASES[roman];
  const hit = BOOKS.find((b) => b.en.toUpperCase() === roman);
  return hit ? hit.id : null;
}

// Which Bible to open: the member's own choice if it is still in the app, else one in their
// language (Nyanja readers get Chewa), else English, else the first there is.
const LANGUAGE_FALLBACK = { nyanja: ["nyanja", "chewa"], chewa: ["chewa", "nyanja"] };

export function pickBible(bibles, saved, lang) {
  if (!bibles?.length) return null;
  const own = bibles.find((b) => b.code === saved?.code);
  if (own) return own;
  for (const want of LANGUAGE_FALLBACK[lang] ?? [lang]) {
    const hit = bibles.find((b) => b.language === want);
    if (hit) return hit;
  }
  return bibles.find((b) => b.language === "en") ?? bibles[0];
}

// A reading position that is really in this Bible: the saved book and chapter if it has
// them, else the same book's last chapter, else the first book there is.
export function placeIn(bible, pos) {
  const books = bible?.books ?? [];
  if (!books.length) return null;
  const book = books.find((b) => b.id === pos?.book) ?? books.find((b) => b.id === "JHN") ?? books[0];
  const chapter = Math.min(Math.max(1, Math.floor(Number(pos?.chapter) || 1)), book.chapters);
  return { book: book.id, chapter };
}

// The chapter after or before this one, across books; null at either end.
export function stepChapter(bible, pos, by) {
  const books = bible?.books ?? [];
  const i = books.findIndex((b) => b.id === pos?.book);
  if (i < 0) return null;
  const chapter = pos.chapter + by;
  if (chapter >= 1 && chapter <= books[i].chapters) return { book: books[i].id, chapter };
  const next = books[i + by];
  if (!next) return null;
  return { book: next.id, chapter: by > 0 ? 1 : next.chapters };
}

const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// Books whose name (in this Bible or in English) or code matches what was typed. Names that
// start with it come first.
export function findBooks(books, query) {
  const q = plain(query);
  if (!q) return books;
  const starts = [];
  const contains = [];
  for (const b of books) {
    const names = [plain(b.name), plain(bookInfo(b.id)?.en), b.id.toLowerCase()];
    if (names.some((n) => n.startsWith(q) || n.replace(/^\d /, "").startsWith(q))) starts.push(b);
    else if (names.some((n) => n.includes(q))) contains.push(b);
  }
  return [...starts, ...contains];
}

// "John 3:16", "John 3:16-18", "John 3:16, 18-19". Verse labels can be ranges ("4-5").
export function verseRef(bookName, chapter, verses) {
  const nums = [];
  for (const v of verses ?? []) {
    const [a, b] = String(v).split("-").map((n) => parseInt(n, 10));
    if (!Number.isFinite(a)) continue;
    for (let n = a; n <= (Number.isFinite(b) ? b : a); n++) nums.push(n);
  }
  const sorted = [...new Set(nums)].sort((x, y) => x - y);
  const parts = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j > i ? `${sorted[i]}-${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return parts.length ? `${bookName} ${chapter}:${parts.join(", ")}` : `${bookName} ${chapter}`;
}

// The words to share: the verses in order, then the reference and which Bible.
export function shareWords(bible, bookName, chapter, items, chosen) {
  const keep = new Set((chosen ?? []).map(String));
  const verses = (items ?? []).filter((it) => it.v != null && keep.has(String(it.v)));
  const text = verses.map((it) => it.t).join(" ");
  const ref = verseRef(bookName, chapter, verses.map((it) => it.v));
  return { ref, text: `${text}\n\n${ref} (${bible?.short || bible?.name || ""})`.replace(/ \(\)$/, "") };
}

// ---- Reading the church's files -------------------------------------------------------

// Strips USFM character markup: footnotes and cross references go, words stay.
export function cleanUsfm(text) {
  return String(text ?? "")
    .replace(/\\f\s.*?\\f\*/gs, "")
    .replace(/\\fe\s.*?\\fe\*/gs, "")
    .replace(/\\x\s.*?\\x\*/gs, "")
    .replace(/\\\+?w\s([^|\\]*)(\|[^\\]*)?\\\+?w\*/g, "$1")
    .replace(/\\\+?[a-z]+[0-9]*\*?/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADINGS = new Set(["s", "s1", "s2", "s3", "s4", "d"]);
const BREAKS = new Set(["p", "m", "pi", "pi1", "pi2", "q", "q1", "q2", "q3", "li", "li1", "li2", "nb", "pc", "mi"]);
const SKIP = new Set(["id", "ide", "usfm", "rem", "toc1", "toc2", "toc3", "h", "mt", "mt1", "mt2", "mt3", "mt4", "ms", "ms1", "ms2",
  "mr", "r", "sr", "ip", "is", "is1", "is2", "iot", "io", "io1", "io2", "imt", "imt1", "imt2", "ie", "cl", "cp", "b", "sts"]);

// One USFM book into { id, name, chapters: [[{ v, t, p? } | { h }]] }. `p` marks a verse that
// starts a new paragraph or line of poetry.
export function parseUsfm(source) {
  const book = { id: null, name: "", chapters: [] };
  let chapter = null;
  let verse = null;
  let breakNext = false;
  const names = {};
  // Notes go first, then the text splits at each verse, chapter and line-start marker, so
  // markup inside a verse (words of Jesus, added words) stays with its verse.
  const text = String(source ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\\f\s.*?\\f\*/gs, "")
    .replace(/\\fe\s.*?\\fe\*/gs, "")
    .replace(/\\x\s.*?\\x\*/gs, "");
  const markers = text.split(/(?=\\[vc]\s)|(?=^\\[a-z]+[0-9]*(?:\s|$))/m);
  for (const chunk of markers) {
    const m = chunk.match(/^\\([a-z]+[0-9]*)\s?([\s\S]*)$/);
    if (!m) continue;
    const [, tag, rest] = m;
    if (tag === "id") {
      book.id = bookId(rest.trim().split(/\s+/)[0]);
      continue;
    }
    if (tag === "toc2" || tag === "h" || tag === "toc1") {
      names[tag] = cleanUsfm(rest.split("\n")[0]);
      continue;
    }
    if (tag === "c") {
      const n = parseInt(rest, 10);
      chapter = [];
      book.chapters[n - 1] = chapter;
      verse = null;
      breakNext = true;
      continue;
    }
    if (!chapter) continue;
    if (tag === "v") {
      const vm = rest.match(/^(\d+[a-z]?(?:-\d+[a-z]?)?)\s*([\s\S]*)$/);
      if (!vm) continue;
      verse = { v: vm[1], t: cleanUsfm(vm[2]) };
      if (breakNext) verse.p = 1;
      breakNext = false;
      chapter.push(verse);
      continue;
    }
    if (HEADINGS.has(tag)) {
      const h = cleanUsfm(rest);
      if (h) chapter.push({ h });
      verse = null;
      breakNext = true;
      continue;
    }
    if (BREAKS.has(tag)) {
      const more = cleanUsfm(rest);
      if (more && verse) verse.t = `${verse.t} ${more}`.trim();
      else breakNext = true;
      continue;
    }
    if (SKIP.has(tag)) continue;
    const more = cleanUsfm(`\\${tag} ${rest}`);
    if (more && verse) verse.t = `${verse.t} ${more}`.trim();
  }
  book.name = names.toc2 || names.h || names.toc1 || bookInfo(book.id)?.en || "";
  book.chapters = Array.from(book.chapters, (c) => c ?? []);
  return book;
}

// A CSV or tab-separated sheet into rows of cells, with quotes handled.
export function parseSheet(source) {
  const text = String(source ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = text.split("\n")[0] ?? "";
  const sep = firstLine.includes("\t") ? "\t" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// Sheet rows with a header (book, chapter, verse, text, and optionally book_name and
// heading) into books in Bible order. Unknown books are listed, not guessed.
export function booksFromSheet(rows) {
  const [head, ...body] = rows;
  const col = (name) => (head ?? []).findIndex((h) => h.trim().toLowerCase().replace(/\s+/g, "_") === name);
  const at = { book: col("book"), chapter: col("chapter"), verse: col("verse"), text: col("text"), name: col("book_name"), heading: col("heading") };
  if (at.book < 0 || at.chapter < 0 || at.verse < 0 || at.text < 0) {
    throw new Error("The sheet needs columns named book, chapter, verse and text.");
  }
  const books = new Map();
  const unknown = new Set();
  for (const r of body) {
    const id = bookId(r[at.book]);
    if (!id) {
      unknown.add(String(r[at.book]).trim());
      continue;
    }
    const c = parseInt(r[at.chapter], 10);
    const v = String(r[at.verse] ?? "").trim();
    if (!Number.isFinite(c) || c < 1 || !v) continue;
    if (!books.has(id)) books.set(id, { id, name: "", chapters: [] });
    const book = books.get(id);
    if (at.name >= 0 && !book.name && r[at.name]?.trim()) book.name = r[at.name].trim();
    const chapter = (book.chapters[c - 1] ??= []);
    const heading = at.heading >= 0 ? String(r[at.heading] ?? "").trim() : "";
    if (heading) chapter.push({ h: heading });
    chapter.push({ v, t: String(r[at.text] ?? "").replace(/\s+/g, " ").trim(), ...(heading || chapter.length === 1 ? { p: 1 } : {}) });
  }
  const list = [...books.values()]
    .sort((a, b) => bookInfo(a.id).order - bookInfo(b.id).order)
    .map((b) => ({ ...b, name: b.name || bookInfo(b.id).en, chapters: Array.from(b.chapters, (c) => c ?? []) }));
  return { books: list, unknown: [...unknown] };
}
