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
