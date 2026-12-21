// A hymn to sing from: large numbered verses, the chorus once after the first verse as
// hymnbooks print it, a text size that is remembered, and the screen kept awake.
import { useKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { bundledHymns } from "../../../data/hymns/index.js";
import { hymnFavItem, isFaved } from "../../../lib/favourites.js";
import { findHymn, mergeHymns } from "../../../lib/hymns.js";
import { hymnsResource } from "../../../lib/resources.js";
import { readJSON, writeJSON } from "../../../lib/storage.js";
import { prefs } from "../../../platform/prefs";
import { shareText } from "../../../platform/share";
import { useApp } from "../../../state/app";
import type { Hymn } from "../../../state/types";
import { useResource } from "../../../state/useResource";
import { Empty, HeartButton, Rise } from "../../../ui/Bits";
import { ShareNetwork } from "../../../ui/icons";
import { Press } from "../../../ui/Press";
import { Screen } from "../../../ui/Screen";
import { T } from "../../../ui/Text";
import { useTheme } from "../../../ui/theme";
import { fonts } from "../../../ui/tokens";
import { hymnbookLabel } from "../../../state/hymnbooks";
import { useT } from "../../../state/language";

const SCALES = [0.9, 1, 1.15, 1.3];
const SIZE_KEY = "upcz.textSize";

export default function HymnPage() {
  useKeepAwake();
  const { collection, id } = useLocalSearchParams<{ collection: string; id: string }>();
  const entry = useResource<{ collection: string; hymns: Hymn[] }>(collection ? hymnsResource(collection) : null);
  const { favs, toggleFav } = useApp();
  const { c } = useTheme();
  const t = useT();
  const [size, setSize] = useState(1);
  const bundled = useMemo(() => (collection ? bundledHymns(collection) : []) as Hymn[], [collection]);
  const merged = useMemo(() => mergeHymns(bundled, entry.data?.hymns) as Hymn[], [bundled, entry.data]);
  const fav = (favs.hymns as { id: number; snapshot?: Hymn }[]).find((f) => String(f.id) === String(id))?.snapshot;
  const hymn = (findHymn(merged, id) as Hymn | null) ?? fav ?? null;
  const label = t(hymnbookLabel(collection ?? ""));

  useEffect(() => {
    void readJSON(prefs, SIZE_KEY, 1).then((v: unknown) => {
      if (Number.isInteger(v)) setSize(Math.max(0, Math.min(SCALES.length - 1, v as number)));
    });
  }, []);
  const change = (by: number) =>
    setSize((now) => {
      const next = Math.max(0, Math.min(SCALES.length - 1, now + by));
      void writeJSON(prefs, SIZE_KEY, next);
      return next;
    });

  if (!hymn) {
    return (
      <Screen title={label} back>
        {entry.status === "loading" ? null : <Empty title={t("This hymn isn't on this phone")} text={t("Connect to the internet and open the hymnbook again.")} />}
      </Screen>
    );
  }

  const scale = SCALES[size];
  const verseStyle = { fontFamily: fonts.read, fontSize: 20 * scale, lineHeight: 31 * scale };
  const chorus = hymn.chorus ? (
    <View style={[styles.chorus, { borderLeftColor: c.red }]}>
      <T v="label" color="red" style={styles.chorusLabel}>{t("Chorus")}</T>
      <T selectable style={[verseStyle, { fontFamily: fonts.readItalic, color: c.ink }]}>{hymn.chorus}</T>
    </View>
  ) : null;

  return (
    <Screen
      title={hymn.title}
      eyebrow={`${label} · ${hymn.number}`}
      back
      titleLines={3}
      right={
        <HeartButton
          on={isFaved(favs, "hymns", hymn.id)}
          onToggle={() => toggleFav("hymns", hymnFavItem(hymn, label))}
          label={t("Keep this hymn in favourites")}
        />
      }
    >
      <View style={styles.tools}>
        <View style={[styles.sizer, { backgroundColor: c.sunken }]}>
          <Press onPress={() => change(-1)} disabled={size === 0} accessibilityLabel={t("Smaller text")} style={styles.sizeBtn} hitSlop={4}>
            <T v="subhead" color={size === 0 ? "ink3" : "ink"}>A</T>
          </Press>
          <View style={[styles.sizeRule, { backgroundColor: c.hairline }]} />
          <Press
            onPress={() => change(1)}
            disabled={size === SCALES.length - 1}
            accessibilityLabel={t("Larger text")}
            style={styles.sizeBtn}
            hitSlop={4}
          >
            <T v="title2" color={size === SCALES.length - 1 ? "ink3" : "ink"} style={styles.bigA}>A</T>
          </Press>
        </View>
        <Press
          onPress={() =>
            void shareText({
              title: `${hymn.number}. ${hymn.title}`,
              text: [`${hymn.number}. ${hymn.title}`, ...(hymn.verses ?? []).map((v, i) => `${i + 1}. ${v}`), hymn.chorus ? `${t("Chorus")}: ${hymn.chorus}` : ""]
                .filter(Boolean)
                .join("\n\n"),
            })
          }
          accessibilityLabel={t("Share this hymn")}
          style={[styles.share, { backgroundColor: c.sunken }]}
        >
          <ShareNetwork size={18} color={c.ink} />
        </Press>
      </View>

      {hymn.notes ? <T v="footnote" color="ink2" style={styles.notes}>{hymn.notes}</T> : null}

      <Rise i={0} style={styles.body}>
        {(hymn.verses ?? []).map((verse, i) => (
          <View key={i}>
            <View style={styles.verse}>
              <T style={[styles.verseNum, { color: c.red, fontSize: 22 * scale, lineHeight: 31 * scale }]} accessible={false}>
                {i + 1}
              </T>
              <T selectable style={[verseStyle, styles.verseText, { color: c.ink }]}>{verse}</T>
            </View>
            {i === 0 ? chorus : null}
          </View>
        ))}
        {!(hymn.verses ?? []).length ? chorus : null}
        <View style={styles.end}>
          <View style={[styles.endRule, { backgroundColor: c.hairline }]} />
        </View>
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, marginBottom: 18 },
  sizer: { flexDirection: "row", alignItems: "center", borderRadius: 999, height: 38, paddingHorizontal: 4 },
  sizeBtn: { width: 44, height: 38, alignItems: "center", justifyContent: "center" },
  sizeRule: { width: 1, height: 18 },
  bigA: { fontSize: 22, lineHeight: 26 },
  share: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  notes: { paddingHorizontal: 22, marginBottom: 18 },
  body: { paddingHorizontal: 22 },
  verse: { flexDirection: "row", gap: 14, marginBottom: 22 },
  verseNum: { width: 22, fontVariant: ["lining-nums"], fontFamily: fonts.display, textAlign: "right" },
  verseText: { flex: 1 },
  chorus: { borderLeftWidth: 2, marginLeft: 36, paddingLeft: 16, marginBottom: 24, gap: 6 },
  chorusLabel: { marginBottom: 2 },
  end: { alignItems: "center", marginTop: 8 },
  endRule: { width: 40, height: 1 },
});
