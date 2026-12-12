// Hymn text parsing, formatting and batch-import helpers (T08, T16 U-29).

export const HYMN_COLLECTIONS = [
  { value: "tumbuka", label: "Tumbuka hymns", shortLabel: "Tumbuka" },
  { value: "chewa", label: "Chewa hymns", shortLabel: "Chewa" },
  { value: "english", label: "English hymns", shortLabel: "English" },
];

export function collectionLabel(value) {
  return HYMN_COLLECTIONS.find((c) => c.value === value)?.label ?? String(value ?? "");
}

// One verse per block; a blank line starts the next verse. Line breaks inside a verse are kept.
export function parseVerses(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((block) => block.split("\n").map((line) => line.replace(/[ \t]+$/, "")).join("\n").trim())
    .filter(Boolean);
}

export function versesToText(verses) {
  return (verses ?? []).join("\n\n");
}

export function hymnMeta(hymn) {
  const count = hymn.verse_count ?? hymn.verses?.length ?? 0;
  const chorus = hymn.has_chorus ?? Boolean(String(hymn.chorus ?? "").trim());
  const verses = `${count} ${count === 1 ? "verse" : "verses"}${chorus ? " and chorus" : ""}`;
  return `${collectionLabel(hymn.collection)} · ${verses}`;
}

export function hymnOneLine(hymn) {
  return `${collectionLabel(hymn.collection)} ${hymn.number}: ${hymn.title}`;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function formatImportOutcome({ created = 0, updated = 0 }) {
  if (created > 0 && updated > 0) {
    return `${plural(created, "hymn", "hymns")} added, ${updated} replaced`;
  }
  if (updated > 0) {
    return `${plural(updated, "hymn", "hymns")} replaced`;
  }
  return `${plural(created, "hymn", "hymns")} added`;
}

// Parses pasted plain-text hymns into structured objects ready for /staff-hymns/import/.
// Format:
//   1 Amazing grace
//   Amazing grace, how sweet the sound
//   That saved a wretch like me
//
//   Chorus: ...
//
//   2 Next hymn title
//   ...
export function parseHymnBatch(text, collection = "english") {
  const normalized = String(text ?? "").replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");

  // Split into non-empty blocks, remembering each block's starting 1-based line number.
  const blocks = [];
  let currentBlock = null;
  for (let i = 0; i < rawLines.length; i += 1) {
    const cleaned = rawLines[i].replace(/[ \t]+$/, "");
    const lineNum = i + 1;
    if (cleaned.trim() === "") {
      if (currentBlock) {
        blocks.push(currentBlock);
        currentBlock = null;
      }
    } else {
      if (!currentBlock) currentBlock = { startLine: lineNum, lines: [] };
      currentBlock.lines.push({ line: lineNum, text: cleaned });
    }
  }
  if (currentBlock) blocks.push(currentBlock);

  if (blocks.length === 0) {
    return { hymns: [], errors: [{ line: 1, message: "Paste at least one hymn." }] };
  }

  const errors = [];
  const hymns = [];
  const seenNumbers = new Map();
  let active = null;

  const headerPattern = /^\s*(\d+)(?:[ \t]+(.*))?$/;
  const chorusPattern = /^\s*Chorus:\s*(.*)$/i;

  function appendBlockContent(hymn, lines, startLine) {
    if (lines.length === 0) return;
    const firstText = lines[0].text;
    const chorusMatch = chorusPattern.exec(firstText);
    if (chorusMatch) {
      const rest = [chorusMatch[1], ...lines.slice(1).map((l) => l.text)].join("\n").trim();
      if (!rest) {
        errors.push({ line: startLine, message: `Line ${startLine}: Chorus is empty.` });
      } else {
        hymn.chorus = rest;
      }
      return;
    }
    const verseText = lines.map((l) => l.text).join("\n").trim();
    if (verseText) hymn.verses.push(verseText);
  }

  for (const block of blocks) {
    const first = block.lines[0];
    const headerMatch = headerPattern.exec(first.text);

    if (headerMatch) {
      const number = Number.parseInt(headerMatch[1], 10);
      const title = (headerMatch[2] ?? "").trim();
      if (!Number.isInteger(number) || number < 1) {
        errors.push({ line: first.line, message: `Line ${first.line}: Hymn numbers must be 1 or higher.` });
        active = null;
        continue;
      }
      if (!title) {
        errors.push({ line: first.line, message: `Line ${first.line}: Hymn ${number} is missing a title.` });
      }
      if (seenNumbers.has(number)) {
        errors.push({
          line: first.line,
          message: `Line ${first.line}: Hymn ${number} appears more than once in this paste.`,
        });
      } else {
        seenNumbers.set(number, first.line);
      }
      active = {
        line: first.line,
        collection,
        number,
        title,
        verses: [],
        chorus: "",
        notes: "",
      };
      hymns.push(active);
      if (block.lines.length > 1) {
        appendBlockContent(active, block.lines.slice(1), block.lines[1].line);
      }
      continue;
    }

    if (!active) {
      errors.push({
        line: first.line,
        message: `Line ${first.line}: Start with a hymn number and title, like "1 Amazing grace".`,
      });
      continue;
    }

    appendBlockContent(active, block.lines, first.line);
  }

  for (const hymn of hymns) {
    if (hymn.verses.length === 0) {
      errors.push({
        line: hymn.line,
        message: `Line ${hymn.line}: Hymn ${hymn.number} has no verses.`,
      });
    }
  }

  if (errors.length > 0) {
    return { hymns: [], errors };
  }

  return {
    hymns: hymns.map(({ collection: col, number, title, verses, chorus, notes }) => ({
      collection: col,
      number,
      title,
      verses,
      chorus,
      notes,
    })),
    errors: [],
  };
}

export function previewHymnBatch(parsedHymns, existingHymns = []) {
  const existing = new Set(
    (existingHymns || []).map((h) => `${h.collection}:${h.number}`),
  );
  return (parsedHymns || []).map((hymn) => ({
    number: hymn.number,
    title: hymn.title,
    verseCount: hymn.verses.length,
    hasChorus: Boolean(hymn.chorus),
    status: existing.has(`${hymn.collection}:${hymn.number}`)
      ? `Replaces hymn ${hymn.number}`
      : "New",
  }));
}
