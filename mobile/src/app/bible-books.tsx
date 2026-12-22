// Choosing where to read (T39): the books of the Bible in order, Old and New Testament, with
// a search field. Tapping a book shows its chapters; tapping a chapter opens it.
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { bookInfo, findBooks } from "../lib/bible.js";
import { haptic } from "../platform/haptics";
import { useBible, type BibleBook } from "../state/bible";
import { useLanguage } from "../state/language";
import { Empty, SectionHead } from "../ui/Bits";
import { useCardStyle } from "../ui/Card";
import { Field } from "../ui/Field";
import { CaretDown, CaretRight, MagnifyingGlass } from "../ui/icons";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

export default function BibleBooks() {
  const { bible, place, go } = useBible();
  const { t } = useLanguage();
  const { c } = useTheme();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(place?.book ?? null);
  const books = useMemo(() => bible?.books ?? [], [bible]);
  const found = useMemo(() => findBooks(books, q) as BibleBook[], [books, q]);

  const pick = (book: string, chapter: number) => {
    haptic.select();
    go({ book, chapter });
    if (router.canGoBack()) router.back();
    else router.replace("/bible-read");
  };

  if (!bible) {
    return (
      <Screen title={t("Books")} back>
        <Empty title={t("The Bible is on its way")} />
      </Screen>
    );
  }

  const sections = q.trim()
    ? [{ title: "", list: found }]
    : [
        { title: t("Old Testament"), list: books.filter((b) => bookInfo(b.id)?.testament === "old") },
        { title: t("New Testament"), list: books.filter((b) => bookInfo(b.id)?.testament === "new") },
      ].filter((s) => s.list.length);

  return (
    <Screen title={t("Books")} eyebrow={bible.name} back>
      <View style={styles.search}>
        <Field
          value={q}
          onChangeText={setQ}
          placeholder={t("Find a book")}
          accessibilityLabel={t("Find a book")}
          autoCorrect={false}
          returnKeyType="search"
          icon={<MagnifyingGlass size={18} color={c.ink3} />}
        />
      </View>
      {found.length === 0 ? (
        <T v="callout" color="ink2" style={styles.none}>{t("No book matches \"{search}\". Check the spelling.", { search: q.trim() })}</T>
      ) : (
        sections.map((s) => (
          <View key={s.title || "found"} style={styles.section}>
            {s.title ? <SectionHead title={s.title} /> : null}
            <BookList books={s.list} open={open} current={place} onOpen={(id) => setOpen(open === id ? null : id)} onPick={pick} />
          </View>
        ))
      )}
    </Screen>
  );
}

function BookList({ books, open, current, onOpen, onPick }: {
  books: BibleBook[];
  open: string | null;
  current: { book: string; chapter: number } | null;
  onOpen: (id: string) => void;
  onPick: (book: string, chapter: number) => void;
}) {
  const { c } = useTheme();
  const { t } = useLanguage();
  const card = useCardStyle();
  return (
    <View style={[card, styles.list]}>
      {books.map((b, i) => {
        const expanded = open === b.id && b.chapters > 1;
        const here = current?.book === b.id;
        return (
          <View key={b.id} style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline } : null}>
            <Press
              scaleTo={0.99}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              aria-expanded={b.chapters > 1 ? expanded : undefined}
              accessibilityLabel={b.chapters > 1 ? t("{book}, {count} chapters", { book: b.name, count: b.chapters }) : b.name}
              onPress={() => (b.chapters > 1 ? onOpen(b.id) : onPick(b.id, 1))}
              style={styles.row}
            >
              <T v="headline" style={styles.grow} color={here ? "tint" : "ink"}>{b.name}</T>
              <T v="footnote" color="ink3">{b.chapters}</T>
              {b.chapters > 1 ? (
                expanded ? <CaretDown size={16} color={c.ink3} /> : <CaretRight size={16} color={c.ink3} />
              ) : <CaretRight size={16} color={c.ink3} />}
            </Press>
            {expanded ? (
              <View style={styles.grid}>
                {Array.from({ length: b.chapters }, (_, k) => k + 1).map((n) => {
                  const on = here && current?.chapter === n;
                  return (
                    <Press
                      key={n}
                      scaleTo={0.94}
                      accessibilityRole="button"
                      accessibilityLabel={t("{book} chapter {n}", { book: b.name, n })}
                      onPress={() => onPick(b.id, n)}
                      style={[styles.cell, { backgroundColor: on ? c.ink : c.sunken }]}
                    >
                      <T v="subhead" style={[styles.cellText, { color: on ? c.paper : c.ink }]}>{n}</T>
                    </Press>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: 20, marginBottom: 16 },
  none: { paddingHorizontal: 24 },
  section: { paddingHorizontal: 20, marginBottom: 24 },
  list: { paddingVertical: 2, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, minHeight: 52 },
  grow: { flex: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  cell: { width: 48, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  cellText: { fontVariant: ["tabular-nums"] },
});
