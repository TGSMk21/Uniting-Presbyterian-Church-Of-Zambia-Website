// One hymnbook: find a hymn by number or by its first words.
import { router, useLocalSearchParams } from "expo-router";
import { useDeferredValue, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { bundledHymns } from "../../data/hymns/index.js";
import { filterHymns, mergeHymns } from "../../lib/hymns.js";
import { hymnsResource } from "../../lib/resources.js";
import type { Hymn } from "../../state/types";
import { useResource } from "../../state/useResource";
import { Empty, SavedNote } from "../../ui/Bits";
import { useCardStyle } from "../../ui/Card";
import { Field } from "../../ui/Field";
import { CaretRight, MagnifyingGlass } from "../../ui/icons";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { hymnbookLabel } from "../../state/hymnbooks";
import { useT } from "../../state/language";

export default function Hymnbook() {
  const { collection } = useLocalSearchParams<{ collection: string }>();
  const entry = useResource<{ collection: string; hymns: Hymn[] }>(collection ? hymnsResource(collection) : null);
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q);
  const bundled = useMemo(() => (collection ? bundledHymns(collection) : []) as Hymn[], [collection]);
  const all = useMemo(() => mergeHymns(bundled, entry.data?.hymns) as Hymn[], [bundled, entry.data]);
  const rows = useMemo(() => filterHymns(all, deferredQ) as Hymn[], [all, deferredQ]);
  const label = t(hymnbookLabel(collection ?? ""));

  return (
    <Screen title={label} back onRefresh={entry.refresh}>
      <View style={styles.pad}>
        <Field
          value={q}
          onChangeText={setQ}
          placeholder={t("Number or first words")}
          icon={<MagnifyingGlass size={18} color={c.ink3} />}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={t("Search {book}", { book: label })}
        />
      </View>
      {bundled.length ? null : <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />}
      {rows.length ? (
        <View style={styles.pad}>
          <View style={[card, styles.rows]}>
            {rows.map((h, k) => (
              <Press
                key={h.id}
                onPress={() =>
                  router.push({ pathname: "/hymn/[collection]/[id]", params: { collection: collection ?? "", id: String(h.id) } })
                }
                scaleTo={0.985}
                style={[styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={t("Hymn {number}, {title}", { number: h.number, title: h.title })}
              >
                <T v="title2" color="red" style={styles.num}>{h.number}</T>
                <View style={styles.grow}>
                  <T v="headline" numberOfLines={2}>{h.title}</T>
                  <T v="footnote" color="ink2">
                    {(h.verses ?? []).length} {(h.verses ?? []).length === 1 ? "verse" : "verses"}
                    {h.chorus ? " · chorus" : ""}
                  </T>
                </View>
                <CaretRight size={15} color={c.ink3} weight="bold" />
              </Press>
            ))}
          </View>
        </View>
      ) : entry.status === "loading" ? null : q.trim() ? (
        <T v="callout" color="ink2" center style={styles.noMatch}>No hymns match "{q.trim()}".</T>
      ) : (
        <Empty title={t("No hymns here yet")} text={t("This hymnbook is still being typed in. Check back soon.")} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  note: { marginHorizontal: 16, marginBottom: 14 },
  rows: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 14 },
  num: { width: 44, textAlign: "center" },
  grow: { flex: 1, gap: 2 },
  noMatch: { marginTop: 24, paddingHorizontal: 32 },
});
