// The church's three hymnbooks, in the order they stand on the shelf.
import { msg } from "../lib/i18n/index.js";

export const HYMNBOOKS = [
  { key: "english", label: msg("English Hymns"), name: "English", lang: "Hymns in English" },
  { key: "chewa", label: msg("Chewa Hymns"), name: "Chewa", lang: "Nyimbo za Chichewa" },
  { key: "tumbuka", label: msg("Tumbuka Hymns"), name: "Tumbuka", lang: "Sumu za Chitumbuka" },
] as const;

export function hymnbookLabel(key: string) {
  return HYMNBOOKS.find((b) => b.key === key)?.label ?? key;
}
