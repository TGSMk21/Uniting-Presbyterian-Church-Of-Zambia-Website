// The app's word list (T38). Finds every English text the app translates, in t("..."),
// tn(n, "...", "..."), msg("...") and translate(code, "..."), and:
//   node scripts/i18n.mjs          writes src/lib/i18n/keys.js
//   node scripts/i18n.mjs --sheet  also writes docs/translations/app-words.csv for translators
//   node scripts/i18n.mjs --check  exits with an error if keys.js is out of date
// The sheet has one column per language; the church's translators fill the gaps, and each
// finished column goes back into src/lib/i18n/catalogs/<language>.js.
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src");
const KEYS_FILE = join(SRC, "lib", "i18n", "keys.js");
const SHEET = join(ROOT, "..", "docs", "translations", "app-words.csv");

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "catalogs" ? [] : files(path);
    return /\.(tsx?|jsx?|mjs)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const STRING = String.raw`"((?:[^"\\\n]|\\.)*)"`;
const PATTERNS = [
  new RegExp(String.raw`\b(?:t|msg)\(\s*${STRING}`, "g"),
  new RegExp(String.raw`\btn\(\s*[^,()]+,\s*${STRING}\s*,\s*${STRING}`, "g"),
  new RegExp(String.raw`\btranslate\(\s*[\w.]+\s*,\s*${STRING}`, "g"),
];

export function findKeys(sources) {
  const keys = new Set();
  for (const text of sources) {
    for (const pattern of PATTERNS) {
      for (const match of text.matchAll(pattern)) {
        for (const raw of match.slice(1)) if (raw !== undefined) keys.add(JSON.parse(`"${raw}"`));
      }
    }
  }
  return [...keys].sort((a, b) => a.localeCompare(b, "en"));
}

export function keysModule(keys) {
  return `// Every English text the app translates, found by scripts/i18n.mjs. Don't edit by hand:
// run \`node scripts/i18n.mjs\` after changing the app's words.
export const APP_KEYS = ${JSON.stringify(keys, null, 2)};
`;
}

const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

async function main() {
  const args = new Set(process.argv.slice(2));
  const keys = findKeys(files(SRC).map((f) => readFileSync(f, "utf8")));
  const text = keysModule(keys);
  if (args.has("--check")) {
    const now = readFileSync(KEYS_FILE, "utf8");
    if (now !== text) {
      console.error("src/lib/i18n/keys.js is out of date. Run: node scripts/i18n.mjs");
      process.exit(1);
    }
    return;
  }
  writeFileSync(KEYS_FILE, text);
  console.log(`${keys.length} texts in src/lib/i18n/keys.js`);
  if (args.has("--sheet")) {
    const { CATALOGS, LANGUAGES } = await import("../src/lib/i18n/index.js");
    const others = LANGUAGES.filter((l) => l.code !== "en");
    const rows = [["English", ...others.map((l) => l.name)]];
    for (const key of keys) rows.push([key, ...others.map((l) => CATALOGS[l.code]?.strings?.[key] ?? "")]);
    mkdirSync(dirname(SHEET), { recursive: true });
    writeFileSync(SHEET, `${rows.map((r) => r.map(csvCell).join(",")).join("\n")}\n`);
    console.log(`Sheet for translators: docs/translations/app-words.csv`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
