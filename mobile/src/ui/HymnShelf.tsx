// The hymnbooks, shown under Hymns on the Sermons and hymns tab: the three books as covers on
// a shelf, then any hymns kept in favourites.
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { bundledHymnCount } from "../data/hymns/index.js";
import { collectionCount } from "../lib/hymns.js";
import { useApp } from "../state/app";
import { HYMNBOOKS } from "../state/hymnbooks";
import type { Hymn, HymnCollection } from "../state/types";
import type { useResource } from "../state/useResource";
import { Rise, SavedNote } from "./Bits";
import { useCardStyle } from "./Card";
import { CrestMark } from "./Crest";
import { CaretRight } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useT } from "../state/language";
import { useTheme } from "./theme";

export type CollectionsEntry = ReturnType<typeof useResource<{ collections: HymnCollection[] }>>;

export function HymnShelf({ collections }: { collections: CollectionsEntry }) {
  const counts = new Map((collections.data?.collections ?? []).map((c) => [c.collection, c.count]));
  const hasBundled = HYMNBOOKS.every((b) => bundledHymnCount(b.key) > 0);
  const { favs } = useApp();
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const kept = favs.hymns as { id: number; title: string; sub: string; snapshot?: Hymn }[];

  return (
    <>
      <T v="callout" color="ink2" style={styles.lede}>
        {t("The church's hymnbooks. Each one downloads once, then opens without the internet.")}
      </T>
      {hasBundled ? null : <SavedNote entry={collections} onRetry={collections.refresh} style={styles.note} />}
      <View style={styles.shelf}>
        {HYMNBOOKS.map((book, i) => {
          const count = collectionCount(counts.get(book.key), bundledHymnCount(book.key));
          return (
            <Rise key={book.key} i={i} style={styles.slot}>
              <Press
                onPress={() => router.push({ pathname: "/hymnbook/[collection]", params: { collection: book.key } })}
                scaleTo={0.96}
                feedback="tap"
                accessibilityLabel={count != null ? t("{book}, {count} hymns", { book: t(book.label), count }) : t(book.label)}
                style={[styles.cover, { backgroundColor: c.deep }]}
              >
                <View style={styles.inset} pointerEvents="none" />
                <View style={styles.spine} pointerEvents="none" />
                <View style={styles.coverTop}>
                  <View style={[styles.seal, { backgroundColor: c.paper }]}>
                    <CrestMark height={28} />
                  </View>
                </View>
                <View style={styles.coverMid}>
                  <T v="title2" center style={styles.coverName} numberOfLines={1} adjustsFontSizeToFit>{book.name}</T>
                  <View style={styles.coverRule} />
                  <T v="label" center style={styles.coverKind}>{t("Hymns")}</T>
                </View>
                <T v="caption" center style={styles.coverCount}>
                  {count != null ? `${count}` : " "}
                </T>
              </Press>
              <T v="footnote" color="ink2" center style={styles.lang} numberOfLines={2}>{book.lang}</T>
            </Rise>
          );
        })}
      </View>

      {kept.length ? (
        <Rise i={3} style={styles.pad}>
          <T v="label" color="ink2" style={styles.groupTitle}>{t("Kept in favourites")}</T>
          <View style={[card, styles.rows]}>
            {kept.map((h, k) => (
              <Press
                key={h.id}
                onPress={() =>
                  router.push({
                    pathname: "/hymn/[collection]/[id]",
                    params: { collection: h.snapshot?.collection ?? "english", id: String(h.id) },
                  })
                }
                scaleTo={0.985}
                style={[styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={h.title}
              >
                <T v="title2" color="red" style={styles.num}>{h.snapshot?.number ?? ""}</T>
                <View style={styles.grow}>
                  <T v="headline" numberOfLines={1}>{h.snapshot?.title ?? h.title}</T>
                  <T v="footnote" color="ink2">{h.sub}</T>
                </View>
                <CaretRight size={15} color={c.ink3} weight="bold" />
              </Press>
            ))}
          </View>
        </Rise>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  lede: { paddingHorizontal: 20, marginBottom: 20 },
  note: { marginHorizontal: 16, marginBottom: 14 },
  shelf: { flexDirection: "row", paddingHorizontal: 16, gap: 12, marginBottom: 28 },
  slot: { flex: 1 },
  cover: {
    aspectRatio: 0.66,
    borderRadius: 6,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    overflow: "hidden",
    justifyContent: "space-between",
    paddingVertical: 16,
    paddingHorizontal: 8,
    boxShadow: "0px 2px 3px rgba(10,14,40,0.18), 0px 12px 24px rgba(10,14,40,0.18)",
  },
  seal: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "rgba(255,255,255,0.5)" },
  inset: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, margin: 6, marginLeft: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", borderRadius: 4 },
  spine: { position: "absolute", left: 0, top: 0, bottom: 0, width: 6, backgroundColor: "rgba(0,0,0,0.22)" },
  coverTop: { alignItems: "center", paddingTop: 4 },
  coverMid: { alignItems: "center", paddingLeft: 4 },
  coverName: { color: "#FFFFFF", fontSize: 21, lineHeight: 25 },
  coverRule: { width: 18, height: 1, backgroundColor: "rgba(255,255,255,0.45)", marginVertical: 7 },
  coverKind: { color: "rgba(255,255,255,0.72)", fontSize: 9.5, letterSpacing: 2.2 },
  coverCount: { color: "rgba(255,255,255,0.55)", paddingLeft: 4 },
  lang: { marginTop: 10, paddingHorizontal: 2 },
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  groupTitle: { marginLeft: 4, marginBottom: 8 },
  rows: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16 },
  num: { width: 40, textAlign: "center" },
  grow: { flex: 1, gap: 2 },
});
