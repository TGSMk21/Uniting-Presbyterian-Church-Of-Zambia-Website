// Adds a Bible to the app (T39). The texts are kept in the app itself, so members can read
// without the internet. Each Bible is a folder in src/data/bible/ with one small file per
// book, and src/data/bible/index.js lists them; the app loads a book only when it is opened.
//
//   node scripts/bible.mjs add <file or folder> --code chewa --name "Buku Lopatulika" \
//        --short BL --language chewa
//       Reads USFM files (a folder of .usfm or .sfm files, one per book, or a single file)
//       or one spreadsheet saved as .csv or .tsv with the columns book, chapter, verse and
//       text (and, if wanted, book_name and heading). --language is the app language it
//       belongs to: en, tumbuka, chewa, nyanja and so on.
//   node scripts/bible.mjs remove <code>     takes a Bible out of the app
//   node scripts/bible.mjs list              shows the Bibles in the app
//   node scripts/bible.mjs index             writes index.js again from the folders
//
// Only add a translation the church has permission to publish in the app.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOOKS, bookInfo, booksFromSheet, parseSheet, parseUsfm, verseRef } from "../src/lib/bible.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DATA = join(HERE, "..", "src", "data", "bible");
const LANGUAGES = ["en", "tumbuka", "chewa", "nyanja", "bemba", "tonga", "lozi", "kaonde", "lunda", "luvale"];

// The books found in a file or folder.
export function readSource(path) {
  const stat = statSync(path);
  const files = stat.isDirectory()
    ? readdirSync(path).filter((f) => /\.(usfm|sfm|ptx|txt|csv|tsv)$/i.test(f)).sort().map((f) => join(path, f))
    : [path];
  const books = new Map();
  const problems = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (/\.(csv|tsv)$/i.test(file)) {
      const { books: found, unknown } = booksFromSheet(parseSheet(text));
      for (const b of found) books.set(b.id, b);
      for (const u of unknown) problems.push(`${basename(file)}: the book "${u}" was not recognised, so it was left out.`);
      continue;
    }
    const book = parseUsfm(text);
    if (!book.id) {
      problems.push(`${basename(file)}: no \\id line with a book code, so it was left out.`);
      continue;
    }
    if (!bookInfo(book.id)) continue;
    books.set(book.id, book);
  }
  const list = [...books.values()].sort((a, b) => bookInfo(a.id).order - bookInfo(b.id).order);
  for (const b of list) {
    const empty = b.chapters.flatMap((c, i) => (c.some((it) => it.v != null) ? [] : [String(i + 1)]));
    // verseRef writes "x 1:2-22, 30"; the part after the colon is the list of chapters.
    if (empty.length) problems.push(`${b.name} has no verses in chapter${empty.length > 1 ? "s" : ""} ${verseRef("x", 1, empty).split(":")[1]}.`);
  }
  return { books: list, problems };
}

export function addBible({ source, code, name, short, language }, dataDir = DATA) {
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(code ?? "")) throw new Error("--code must be short lowercase letters, such as chewa or en-web.");
  if (!name) throw new Error("--name is needed, for example \"Buku Lopatulika\".");
  if (!LANGUAGES.includes(language)) throw new Error(`--language must be one of ${LANGUAGES.join(", ")}.`);
  const { books, problems } = readSource(source);
  if (!books.length) throw new Error("No books were found in that file or folder.");
  const dir = join(dataDir, code);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const b of books) writeFileSync(join(dir, `${b.id}.json`), JSON.stringify({ chapters: b.chapters }));
  const meta = {
    code, name, short: short || name, language,
    books: books.map((b) => ({ id: b.id, name: b.name, chapters: b.chapters.length })),
  };
  writeFileSync(join(dir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
  writeIndex(dataDir);
  return { meta, problems };
}

export function removeBible(code, dataDir = DATA) {
  rmSync(join(dataDir, code), { recursive: true, force: true });
  writeIndex(dataDir);
}

export function listBibles(dataDir = DATA) {
  if (!existsSync(dataDir)) return [];
  return readdirSync(dataDir)
    .filter((d) => existsSync(join(dataDir, d, "meta.json")))
    .map((d) => JSON.parse(readFileSync(join(dataDir, d, "meta.json"), "utf8")))
    .sort((a, b) => LANGUAGES.indexOf(a.language) - LANGUAGES.indexOf(b.language) || a.code.localeCompare(b.code));
}

export function indexModule(bibles) {
  const body = bibles.map((m) => {
    const books = m.books.map((b) => `      { id: ${JSON.stringify(b.id)}, name: ${JSON.stringify(b.name)}, chapters: ${b.chapters} },`).join("\n");
    const load = m.books.map((b) => `      ${JSON.stringify(b.id)}: () => require(${JSON.stringify(`./${m.code}/${b.id}.json`)}),`).join("\n");
    return `  {
    code: ${JSON.stringify(m.code)},
    name: ${JSON.stringify(m.name)},
    short: ${JSON.stringify(m.short)},
    language: ${JSON.stringify(m.language)},${m.attribution ? `\n    attribution: ${JSON.stringify(m.attribution)},` : ""}
    books: [
${books}
    ],
    load: {
${load}
    },
  },`;
  });
  return `// Made by scripts/bible.mjs from the folders next to this file. Do not edit by hand.
// Each book is required only when it is opened.
export const BIBLES = [${body.length ? `\n${body.join("\n")}\n` : ""}];
`;
}

export function writeIndex(dataDir = DATA) {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, "index.js"), indexModule(listBibles(dataDir)));
}

function option(args, name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "add") {
    const source = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
    if (!source || !existsSync(source)) throw new Error("Give the file or folder to read, for example: add ~/bibles/chewa --code chewa ...");
    const { meta, problems } = addBible({
      source, code: option(args, "code"), name: option(args, "name"), short: option(args, "short"), language: option(args, "language"),
    });
    const chapters = meta.books.reduce((n, b) => n + b.chapters, 0);
    console.log(`Added ${meta.name} (${meta.code}): ${meta.books.length} of ${BOOKS.length} books, ${chapters} chapters.`);
    for (const p of problems) console.log(`  Check: ${p}`);
  } else if (command === "remove") {
    if (!args[0]) throw new Error("Give the code of the Bible to remove.");
    removeBible(args[0]);
    console.log(`Removed ${args[0]}.`);
  } else if (command === "list") {
    const all = listBibles();
    if (!all.length) console.log("No Bibles in the app yet.");
    for (const m of all) console.log(`${m.code}  ${m.name}  (${m.language}, ${m.books.length} books)`);
  } else if (command === "index") {
    writeIndex();
    console.log("index.js written.");
  } else {
    console.log("Use: add <file or folder> --code --name --short --language | remove <code> | list | index");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

