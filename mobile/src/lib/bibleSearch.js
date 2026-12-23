// Offline-first Bible search supporting direct scripture references, exact phrases,
// KJV-to-GNT wording bridges, and semantic topic matching over the bundled Bible.

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can", "do", "does",
  "for", "from", "had", "has", "have", "he", "her", "him", "his", "how", "i", "if", "in",
  "into", "is", "it", "its", "me", "my", "of", "on", "or", "our", "out", "say", "says",
  "she", "should", "so", "that", "the", "their", "them", "there", "these", "they", "this",
  "to", "us", "was", "we", "were", "what", "when", "where", "which", "who", "why", "will",
  "with", "would", "you", "your", "about", "verse", "verses", "bible", "scripture",
  "scriptures", "passage", "passages", "feel", "feeling", "someone", "something", "times",
]);

const BOOK_ALIASES = {
  gen: "GEN", ge: "GEN", gn: "GEN",
  exo: "EXO", ex: "EXO", exod: "EXO",
  lev: "LEV", le: "LEV", lv: "LEV",
  num: "NUM", nu: "NUM", nm: "NUM",
  deu: "DEU", dt: "DEU", deut: "DEU",
  jos: "JOS", josh: "JOS",
  jdg: "JDG", judg: "JDG", judges: "JDG",
  rut: "RUT", rth: "RUT", ruth: "RUT",
  "1sa": "1SA", "1sam": "1SA", "1samuel": "1SA",
  "2sa": "2SA", "2sam": "2SA", "2samuel": "2SA",
  "1ki": "1KI", "1kgs": "1KI", "1kings": "1KI",
  "2ki": "2KI", "2kgs": "2KI", "2kings": "2KI",
  "1ch": "1CH", "1chr": "1CH", "1chron": "1CH", "1chronicles": "1CH",
  "2ch": "2CH", "2chr": "2CH", "2chron": "2CH", "2chronicles": "2CH",
  ezr: "EZR", ezra: "EZR",
  neh: "NEH",
  est: "EST", esth: "EST",
  job: "JOB",
  psa: "PSA", ps: "PSA", psalm: "PSA", psalms: "PSA",
  pro: "PRO", pr: "PRO", prov: "PRO", proverbs: "PRO",
  ecc: "ECC", eccl: "ECC", eccles: "ECC",
  sng: "SNG", song: "SNG", sos: "SNG", songofsongs: "SNG", songofsolomon: "SNG",
  isa: "ISA", is: "ISA",
  jer: "JER", jr: "JER",
  lam: "LAM", la: "LAM",
  ezk: "EZK", eze: "EZK", ezek: "EZK",
  dan: "DAN", da: "DAN", dn: "DAN",
  hos: "HOS", ho: "HOS",
  jol: "JOL", joel: "JOL",
  amo: "AMO", am: "AMO", amos: "AMO",
  oba: "OBA", ob: "OBA", obad: "OBA",
  jon: "JON", jonah: "JON",
  mic: "MIC", mi: "MIC",
  nam: "NAM", nah: "NAM",
  hab: "HAB",
  zep: "ZEP", zeph: "ZEP",
  hag: "HAG",
  zec: "ZEC", zech: "ZEC",
  mal: "MAL",
  mat: "MAT", mt: "MAT", matt: "MAT",
  mrk: "MRK", mk: "MRK", mark: "MRK",
  luk: "LUK", lk: "LUK", luke: "LUK",
  jhn: "JHN", jn: "JHN", joh: "JHN", john: "JHN",
  act: "ACT", ac: "ACT", acts: "ACT",
  rom: "ROM", ro: "ROM", rm: "ROM",
  "1co": "1CO", "1cor": "1CO", "1corinthians": "1CO",
  "2co": "2CO", "2cor": "2CO", "2corinthians": "2CO",
  gal: "GAL", ga: "GAL",
  eph: "EPH",
  php: "PHP", phil: "PHP", philippians: "PHP",
  col: "COL",
  "1th": "1TH", "1thes": "1TH", "1thess": "1TH", "1thessalonians": "1TH",
  "2th": "2TH", "2thes": "2TH", "2thess": "2TH", "2thessalonians": "2TH",
  "1ti": "1TI", "1tim": "1TI", "1timothy": "1TI",
  "2ti": "2TI", "2tim": "2TI", "2timothy": "2TI",
  tit: "TIT", titus: "TIT",
  phm: "PHM", philem: "PHM", philemon: "PHM",
  heb: "HEB",
  jas: "JAS", jam: "JAS", james: "JAS",
  "1pe": "1PE", "1pet": "1PE", "1peter": "1PE",
  "2pe": "2PE", "2pet": "2PE", "2peter": "2PE",
  "1jn": "1JN", "1joh": "1JN", "1john": "1JN",
  "2jn": "2JN", "2joh": "2JN", "2john": "2JN",
  "3jn": "3JN", "3joh": "3JN", "3john": "3JN",
  jud: "JUD", jude: "JUD",
  rev: "REV", re: "REV", revelation: "REV", revelations: "REV",
};

// Curated semantic clusters + KJV-to-GNT phrasing bridges so searching by meaning, emotion,
// life situation, or traditional KJV wording finds the right passages in the bundled GNT text.
const SEMANTIC_CLUSTERS = [
  {
    name: "anxiety",
    triggers: ["anxious", "anxiety", "worry", "worried", "worries", "stress", "stressed", "panic", "overwhelmed", "nervous", "care", "cast all your care"],
    terms: ["worry", "worried", "anxious", "peace", "trust", "care", "troubled", "afraid", "rest"],
    refs: ["PHP:4:6", "PHP:4:7", "MAT:6:25", "MAT:6:34", "1PE:5:7", "ISA:41:10", "PSA:94:19", "JHN:14:27"],
  },
  {
    name: "fear",
    triggers: ["fear", "afraid", "scared", "frightened", "courage", "brave", "fear not", "valley of the shadow of death", "shadow of death", "danger"],
    terms: ["afraid", "fear", "courage", "strong", "protect", "shield", "refuge", "darkness", "shepherd"],
    refs: ["JOS:1:9", "2TI:1:7", "PSA:23:4", "PSA:27:1", "ISA:41:10", "PSA:91:1", "PSA:91:2", "PSA:56:3"],
  },
  {
    name: "grief",
    triggers: ["grief", "grieving", "loss", "mourn", "mourning", "sad", "sadness", "crying", "tears", "heartbroken", "brokenhearted", "lonely", "depressed", "depression", "comfort", "bereaved", "death"],
    terms: ["tears", "weep", "mourn", "comfort", "brokenhearted", "sorrow", "sadness", "lonely", "near", "heal"],
    refs: ["PSA:34:18", "MAT:5:4", "REV:21:4", "PSA:147:3", "2CO:1:3", "2CO:1:4", "JHN:14:1", "PSA:23:4", "PSA:30:5"],
  },
  {
    name: "forgiveness",
    triggers: ["forgive", "forgiveness", "forgiving", "mercy", "pardon", "hurt", "grudge", "bitter", "bitterness", "enemy", "enemies", "reconcile", "wronged"],
    terms: ["forgive", "forgiven", "mercy", "pardon", "kind", "compassion", "enemies", "sins", "offense"],
    refs: ["MAT:6:14", "MAT:6:15", "EPH:4:32", "COL:3:13", "MAT:18:21", "MAT:18:22", "1JN:1:9", "LUK:6:37", "PSA:103:12"],
  },
  {
    name: "love",
    triggers: ["love", "loving", "charity", "compassion", "kindness", "patient", "charity suffereth long", "god so loved", "love one another"],
    terms: ["love", "loved", "patient", "kind", "compassion", "neighbor", "heart", "world"],
    refs: ["1CO:13:4", "1CO:13:5", "1CO:13:7", "1CO:13:13", "JHN:3:16", "1JN:4:8", "ROM:8:38", "ROM:8:39", "MAT:22:37", "JHN:13:34"],
  },
  {
    name: "strength",
    triggers: ["strength", "strong", "weak", "weakness", "tired", "weary", "exhausted", "burnout", "endure", "endurance", "i can do all things", "mount up with wings", "heavy laden"],
    terms: ["strength", "strong", "weak", "tired", "weary", "rest", "eagles", "power", "burden"],
    refs: ["ISA:40:29", "ISA:40:31", "PHP:4:13", "MAT:11:28", "MAT:11:29", "2CO:12:9", "PSA:46:1", "NEH:8:10"],
  },
  {
    name: "guidance",
    triggers: ["guidance", "guide", "wisdom", "wise", "decision", "decisions", "direction", "path", "confused", "lost", "discernment", "thy word is a lamp", "lean not"],
    terms: ["wisdom", "guide", "path", "trust", "lamp", "light", "lead", "understanding", "plans"],
    refs: ["PRO:3:5", "PRO:3:6", "JAS:1:5", "PSA:119:105", "JER:29:11", "PSA:32:8", "ISA:30:21"],
  },
  {
    name: "peace",
    triggers: ["peace", "peaceful", "calm", "still", "quiet", "rest", "storm", "be still and know", "still small voice", "peacemakers"],
    terms: ["peace", "calm", "still", "quiet", "rest", "guard", "heart", "whisper"],
    refs: ["JHN:14:27", "PHP:4:7", "PSA:46:10", "ISA:26:3", "NUM:6:24", "NUM:6:26", "MAT:5:9", "1KI:19:12"],
  },
  {
    name: "hope",
    triggers: ["hope", "hopeful", "future", "promise", "promises", "waiting", "despair", "hopeless", "purpose", "plans"],
    terms: ["hope", "future", "promise", "plans", "prosper", "renew", "wait", "good"],
    refs: ["JER:29:11", "ROM:15:13", "ROM:8:28", "LAM:3:22", "LAM:3:23", "HEB:11:1", "PSA:42:11"],
  },
  {
    name: "faith",
    triggers: ["faith", "trust", "doubt", "doubting", "believe", "believing", "miracle", "mustard seed", "walk by faith"],
    terms: ["faith", "believe", "trust", "mustard", "unseen", "confident", "doubt"],
    refs: ["HEB:11:1", "MAT:17:20", "2CO:5:7", "MRK:9:23", "MRK:9:24", "EPH:2:8", "ROM:10:17"],
  },
  {
    name: "healing",
    triggers: ["healing", "heal", "healed", "sick", "sickness", "ill", "illness", "disease", "health", "pain", "by his stripes", "recovery"],
    terms: ["heal", "healed", "sick", "disease", "wounds", "restore", "health", "pain"],
    refs: ["ISA:53:5", "JER:17:14", "PSA:103:2", "PSA:103:3", "JAS:5:14", "JAS:5:15", "PSA:147:3", "EXO:15:26"],
  },
  {
    name: "prayer",
    triggers: ["pray", "prayer", "praying", "prayers", "fasting", "intercede", "intercession", "ask and it shall be given", "lords prayer", "our father"],
    terms: ["pray", "prayer", "ask", "seek", "knock", "hear", "answer", "thanksgiving"],
    refs: ["MAT:6:9", "MAT:7:7", "1TH:5:17", "PHP:4:6", "JAS:5:16", "2CH:7:14", "JHN:15:7", "JER:33:3"],
  },
  {
    name: "salvation",
    triggers: ["salvation", "saved", "save", "grace", "gospel", "repent", "repentance", "born again", "eternal life", "wages of sin", "redeem", "redemption"],
    terms: ["save", "saved", "salvation", "grace", "repent", "eternal", "confess", "cross", "gift"],
    refs: ["JHN:3:16", "ROM:6:23", "EPH:2:8", "EPH:2:9", "ROM:10:9", "ACT:4:12", "2CO:5:17", "JHN:14:6"],
  },
  {
    name: "giving",
    triggers: ["giving", "give", "generous", "generosity", "tithe", "tithing", "offering", "money", "provision", "provide", "poor", "wealth", "finance", "finances", "cheerful giver"],
    terms: ["give", "cheerful", "generous", "tithe", "poor", "supply", "needs", "treasure", "blessing"],
    refs: ["2CO:9:7", "MAL:3:10", "PHP:4:19", "PRO:11:25", "LUK:6:38", "MAT:6:21", "PRO:3:9"],
  },
  {
    name: "family",
    triggers: ["marriage", "marry", "husband", "wife", "wedding", "family", "children", "child", "parent", "parents", "parenting", "home", "household"],
    terms: ["husband", "wife", "marriage", "children", "parents", "honor", "father", "mother", "household"],
    refs: ["EPH:5:25", "GEN:2:24", "PRO:22:6", "EPH:6:1", "EPH:6:4", "JOS:24:15", "COL:3:18", "COL:3:19"],
  },
  {
    name: "gratitude",
    triggers: ["gratitude", "grateful", "thankful", "thanks", "thanksgiving", "praise", "worship", "joy", "joyful", "rejoice", "sing", "glad"],
    terms: ["thanks", "thankful", "praise", "worship", "joy", "rejoice", "sing", "glad", "bless"],
    refs: ["1TH:5:18", "PSA:100:1", "PSA:100:4", "PSA:118:24", "PSA:150:6", "PHP:4:4", "PSA:107:1"],
  },
  {
    name: "temptation",
    triggers: ["temptation", "tempted", "sin", "sinning", "lust", "anger", "angry", "self control", "purity", "pure", "resist"],
    terms: ["temptation", "tempted", "escape", "resist", "anger", "pure", "sin", "clean"],
    refs: ["1CO:10:13", "JAS:1:19", "PSA:51:10", "MAT:26:41", "JAS:4:7", "EPH:4:26"],
  },
  {
    name: "humility",
    triggers: ["humility", "humble", "pride", "proud", "serve", "service", "servant", "leadership", "leader", "work", "job", "diligence"],
    terms: ["humble", "proud", "serve", "servant", "work", "heart", "diligent", "kindness"],
    refs: ["MIC:6:8", "PHP:2:3", "PHP:2:4", "COL:3:23", "PRO:16:18", "MRK:10:45", "1PE:5:6"],
  },
  {
    name: "spirit",
    triggers: ["holy spirit", "spirit", "fruit of the spirit", "pentecost", "comforter", "helper", "gifts of the spirit"],
    terms: ["spirit", "fruit", "love", "joy", "peace", "patience", "helper", "power"],
    refs: ["GAL:5:22", "GAL:5:23", "ACT:1:8", "JHN:14:26", "ROM:8:26", "ACT:2:4", "2CO:3:17"],
  },
  {
    name: "community",
    triggers: ["church", "unity", "fellowship", "community", "friend", "friends", "friendship", "encourage", "encouragement", "together", "brotherhood"],
    terms: ["together", "unity", "encourage", "friend", "body", "members", "gather", "harmony"],
    refs: ["HEB:10:24", "HEB:10:25", "MAT:18:20", "PSA:133:1", "PRO:17:17", "ECC:4:9", "1CO:12:27"],
  },
  {
    name: "protection",
    triggers: ["protection", "protect", "armor of god", "armour of god", "spiritual warfare", "shield", "refuge", "safety", "safe", "weapon", "no weapon"],
    terms: ["armor", "shield", "sword", "refuge", "fortress", "protect", "shadow", "wings", "safe"],
    refs: ["EPH:6:11", "EPH:6:13", "PSA:91:1", "PSA:91:4", "ISA:54:17", "2TH:3:3", "PSA:121:7", "PSA:121:8"],
  },
  {
    name: "shepherd",
    triggers: ["shepherd", "green pastures", "still waters", "good shepherd", "i shall not want", "cup runneth over"],
    terms: ["shepherd", "green", "grass", "pools", "water", "paths", "sheep", "flock"],
    refs: ["PSA:23:1", "PSA:23:2", "PSA:23:3", "PSA:23:4", "PSA:23:6", "JHN:10:11"],
  },
  {
    name: "jesus",
    triggers: ["bread of life", "living water", "light of the world", "way truth life", "resurrection", "easter", "christmas", "birth of jesus", "nativity", "cross", "crucifixion"],
    terms: ["bread", "living", "water", "light", "world", "way", "truth", "life", "risen", "born"],
    refs: ["JHN:6:35", "JHN:8:12", "JHN:14:6", "JHN:11:25", "LUK:2:11", "ISA:9:6", "MAT:28:6", "JHN:1:1"],
  },
];

export const SUGGESTED_SEARCHES = [
  "The Lord is my shepherd",
  "Feeling anxious",
  "Forgiveness",
  "Strength when weak",
  "John 3:16",
  "Guidance and wisdom",
];

export function normalizeText(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stemWord(word) {
  let w = String(word ?? "").toLowerCase();
  if (w.length <= 3) return w;
  if (w.endsWith("iness") && w.length > 6) return `${w.slice(0, -5)}y`;
  if (w.endsWith("ness") && w.length > 6) return w.slice(0, -4);
  if (w.endsWith("ful") && w.length > 5) return w.slice(0, -3);
  if (w.endsWith("less") && w.length > 6) return w.slice(0, -4);
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith("ing") && w.length > 5) {
    const base = w.slice(0, -3);
    return base.length >= 3 && base[base.length - 1] === base[base.length - 2] ? base.slice(0, -1) : base;
  }
  if (w.endsWith("ed") && w.length > 4) {
    const base = w.slice(0, -2);
    return base.length >= 3 && base[base.length - 1] === base[base.length - 2] ? base.slice(0, -1) : base;
  }
  if (w.endsWith("es") && w.length > 4 && /(sh|ch|x|z|s)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) return w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  const norm = normalizeText(text);
  if (!norm) return [];
  return norm.split(" ").filter(Boolean);
}

export function contentTokens(text) {
  const all = tokenize(text);
  const filtered = all.filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  return filtered.length ? filtered : all;
}

export function parseReference(rawQuery, books = []) {
  const q = String(rawQuery ?? "").trim();
  const match = q.match(/^([1-3]?\s*[a-zA-Z][a-zA-Z\s]*?)\s+(\d+)(?:\s*[:.\s]\s*(\d+))?(?:\s*[-\u2013]\s*\d+)?$/);
  if (!match) return null;
  const rawBook = match[1].toLowerCase().replace(/[^a-z0-9]/g, "");
  const chapter = Number(match[2]);
  const verse = match[3] ? String(Number(match[3])) : null;
  if (!Number.isInteger(chapter) || chapter < 1) return null;

  let bookId = BOOK_ALIASES[rawBook] ?? null;
  if (!bookId && books.length) {
    const found = books.find((b) => {
      const compact = b.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      return compact === rawBook || compact.startsWith(rawBook) || b.id.toLowerCase() === rawBook;
    });
    if (found) bookId = found.id;
  }
  if (!bookId) return null;
  const bookObj = books.find((b) => b.id === bookId);
  if (bookObj && chapter > bookObj.chapters) return null;
  return {
    book: bookId,
    bookName: bookObj?.name ?? bookId,
    chapter,
    verse,
  };
}

export function expandSemanticQuery(rawQuery) {
  const norm = normalizeText(rawQuery);
  const tokens = contentTokens(rawQuery);
  const stems = tokens.map(stemWord);
  const expandedTerms = new Set();
  const boostedRefs = new Map();
  const matchedTopics = [];

  for (const cluster of SEMANTIC_CLUSTERS) {
    let hits = 0;
    for (const trig of cluster.triggers) {
      if (trig.includes(" ")) {
        if (norm.includes(trig)) hits += 2;
      } else {
        const trigStem = stemWord(trig);
        if (tokens.includes(trig) || stems.includes(trigStem)) hits += 1;
      }
    }
    if (hits > 0) {
      matchedTopics.push(cluster.name);
      for (const term of cluster.terms) expandedTerms.add(stemWord(term));
      for (const ref of cluster.refs) {
        const prev = boostedRefs.get(ref) ?? 0;
        boostedRefs.set(ref, Math.max(prev, 65 + Math.min(hits, 3) * 10));
      }
    }
  }

  return { norm, tokens, stems, expandedTerms, boostedRefs, matchedTopics };
}

function verseMatchesRef(verse, refKey) {
  // Verse numbers in GNT can occasionally be ranges like "3-4".
  const [book, ch, v] = refKey.split(":");
  if (verse.book !== book || String(verse.chapter) !== ch) return false;
  if (!v) return true;
  if (verse.verse === v) return true;
  const range = String(verse.verse).match(/^(\d+)-(\d+)$/);
  if (range) {
    const n = Number(v);
    return n >= Number(range[1]) && n <= Number(range[2]);
  }
  return false;
}

export function buildQueryContext(rawQuery, books = []) {
  const ref = parseReference(rawQuery, books);
  const semantic = expandSemanticQuery(rawQuery);
  // Pre-group boosted refs by "BOOK:CHAPTER" for O(1) lookup while scanning 30k verses.
  const boostsByChapter = new Map();
  for (const [refKey, boost] of semantic.boostedRefs.entries()) {
    const [book, ch] = refKey.split(":");
    const ck = `${book}:${ch}`;
    const list = boostsByChapter.get(ck) ?? [];
    list.push({ refKey, boost });
    boostsByChapter.set(ck, list);
  }
  return {
    raw: String(rawQuery ?? "").trim(),
    ref,
    ...semantic,
    boostsByChapter,
  };
}

export function scoreVerse(entry, ctx) {
  let score = 0;
  let exactPhrase = false;
  let keywordHits = 0;

  if (ctx.ref && entry.book === ctx.ref.book && entry.chapter === ctx.ref.chapter) {
    if (!ctx.ref.verse) {
      if (entry.verse === "1" || entry.verse.startsWith("1-")) {
        return { score: 1000, kind: "reference" };
      }
    } else if (verseMatchesRef(entry, `${ctx.ref.book}:${ctx.ref.chapter}:${ctx.ref.verse}`)) {
      return { score: 1000, kind: "reference" };
    }
  }

  const textNorm = entry.norm;
  if (ctx.norm.length >= 3 && textNorm.includes(ctx.norm)) {
    score += 140;
    exactPhrase = true;
  }

  if (ctx.tokens.length) {
    let lastPos = -1;
    let inOrder = true;
    const seen = new Set();
    for (let i = 0; i < ctx.tokens.length; i++) {
      const tok = ctx.tokens[i];
      const stem = ctx.stems[i];
      if (seen.has(stem)) continue;
      seen.add(stem);
      const exactIdx = textNorm.indexOf(tok);
      const stemIdx = exactIdx >= 0 ? exactIdx : (stem.length >= 3 ? textNorm.indexOf(stem) : -1);
      if (stemIdx >= 0) {
        keywordHits += 1;
        score += exactIdx >= 0 ? 22 : 15;
        if (stemIdx < lastPos) inOrder = false;
        lastPos = stemIdx;
      } else {
        inOrder = false;
      }
    }
    if (seen.size >= 2 && keywordHits === seen.size) {
      score += 48;
      if (inOrder) score += 26;
    }
  }

  // Semantic boost for matching concept clusters (only when query matched a concept).
  const chapterBoosts = ctx.boostsByChapter.get(`${entry.book}:${entry.chapter}`);
  let semanticBoost = 0;
  if (chapterBoosts) {
    for (const item of chapterBoosts) {
      if (verseMatchesRef(entry, item.refKey)) {
        semanticBoost = Math.max(semanticBoost, item.boost);
      }
    }
  }

  let semanticTermHits = 0;
  if (ctx.expandedTerms.size) {
    for (const term of ctx.expandedTerms) {
      if (term.length >= 3 && textNorm.includes(term)) {
        semanticTermHits += 1;
      }
    }
    if (semanticTermHits >= 2 || semanticBoost > 0) {
      score += Math.min(semanticTermHits, 4) * 8 + semanticBoost;
    }
  }

  if (score <= 0) return null;
  // Require meaningful match so single-character noise doesn't flood results.
  if (!exactPhrase && keywordHits === 0 && semanticBoost === 0 && semanticTermHits < 2) return null;

  const kind = exactPhrase
    ? "exact"
    : keywordHits > 0 && keywordHits >= Math.min(ctx.tokens.length, 2)
      ? "phrase"
      : "semantic";
  return { score, kind };
}

export function flattenBibleBook(book, data) {
  const out = [];
  const chapters = Array.isArray(data?.chapters) ? data.chapters : [];
  for (let c = 0; c < chapters.length; c++) {
    const items = chapters[c];
    if (!Array.isArray(items)) continue;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it?.v || !it?.t) continue;
      out.push({
        id: `${book.id}:${c + 1}:${it.v}`,
        book: book.id,
        bookName: book.name,
        chapter: c + 1,
        verse: String(it.v),
        text: it.t,
        norm: normalizeText(it.t),
      });
    }
  }
  return out;
}

export function searchIndex(entries, rawQuery, { books = [], limit = 40 } = {}) {
  const trimmed = String(rawQuery ?? "").trim();
  if (trimmed.length < 2) return [];
  const ctx = buildQueryContext(trimmed, books);
  if (!ctx.ref && ctx.tokens.length === 0 && ctx.matchedTopics.length === 0) return [];

  const matches = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const hit = scoreVerse(entry, ctx);
    if (!hit) continue;
    matches.push({
      id: entry.id,
      book: entry.book,
      bookName: entry.bookName,
      chapter: entry.chapter,
      verse: entry.verse,
      text: entry.text,
      score: hit.score,
      kind: hit.kind,
    });
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, limit);
}

// Per-Bible cached verse index, built incrementally in small chunks so Android never stalls.
const indexCache = new Map();

function nextTick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function ensureBibleIndex(bible, { chunkSize = 6, isCancelled = () => false } = {}) {
  if (!bible?.code || !bible.load) return [];
  let state = indexCache.get(bible.code);
  if (!state) {
    state = { entries: [], nextBook: 0, complete: false };
    indexCache.set(bible.code, state);
  }
  if (state.complete) return state.entries;

  const books = bible.books ?? [];
  while (state.nextBook < books.length) {
    if (isCancelled()) return null;
    const end = Math.min(books.length, state.nextBook + chunkSize);
    for (let i = state.nextBook; i < end; i++) {
      const book = books[i];
      const loader = bible.load[book.id];
      if (!loader) continue;
      try {
        const data = loader();
        const rows = flattenBibleBook(book, data);
        for (let r = 0; r < rows.length; r++) state.entries.push(rows[r]);
      } catch {
        // Ignore a book that cannot be read.
      }
    }
    state.nextBook = end;
    if (state.nextBook < books.length) await nextTick();
  }

  state.complete = true;
  return state.entries;
}

export async function searchBibleAsync({ bible, query, limit = 40, chunkSize = 6, isCancelled = () => false }) {
  const trimmed = String(query ?? "").trim();
  if (trimmed.length < 2) return [];
  const entries = await ensureBibleIndex(bible, { chunkSize, isCancelled });
  if (!entries || isCancelled()) return null;
  return searchIndex(entries, trimmed, { books: bible.books ?? [], limit });
}
