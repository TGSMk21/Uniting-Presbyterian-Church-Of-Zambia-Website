// What you've kept, saved on this phone so it opens without the internet.
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { KINDS, sectionLabel } from "../lib/favourites.js";
import { msg } from "../lib/i18n/index.js";
import { useApp } from "../state/app";
import type { Hymn, Verse } from "../state/types";
import { HeartButton, Rise } from "../ui/Bits";
import { useCardStyle } from "../ui/Card";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { useT } from "../state/language";

type Kind = "messages" | "verses" | "sermons" | "hymns";
type Fav = { id: number | string; title: string; sub: string; branchSlug: string; snapshot?: unknown; stale?: boolean };

const HINTS: Record<Kind, string> = {
  messages: msg("Tap the heart on today's message to keep it here."),
  verses: msg("Tap the heart on the daily verse to keep it here."),
  sermons: msg("Tap the heart on any sermon to keep it here."),
  hymns: msg("Tap the heart on any hymn to keep it here."),
};

function openFav(kind: Kind, f: Fav) {
  if (kind === "messages") router.push({ pathname: "/message/[id]", params: { id: String(f.id) } });
  else if (kind === "sermons") router.push({ pathname: "/sermon/[id]", params: { id: String(f.id) } });
  else if (kind === "hymns")
    router.push({ pathname: "/hymn/[collection]/[id]", params: { collection: (f.snapshot as Hymn)?.collection ?? "english", id: String(f.id) } });
}

export default function Favourites() {
  const { favs, toggleFav } = useApp();
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();

  return (
    <Screen title={t("Favourites")} back>
      <T v="callout" color="ink2" style={styles.lede}>{t("What you've kept. Saved on this phone only, so it all works offline.")}</T>
      {(KINDS as Kind[]).map((kind, i) => {
        const list = (favs[kind] ?? []) as Fav[];
        return (
          <Rise key={kind} i={i} style={styles.pad}>
            <T v="label" color="ink2" style={styles.groupTitle}>{t(sectionLabel(kind))}</T>
            {list.length ? (
              <View style={[card, styles.rows]}>
                {list.map((f, k) => {
                  const verse = kind === "verses" ? (f.snapshot as (Verse & { date?: string }) | undefined) : undefined;
                  const body = (
                    <>
                      <View style={styles.grow}>
                        {verse?.text ? (
                          <T v="quote" numberOfLines={4}>{verse.text}</T>
                        ) : (
                          <T v="headline" numberOfLines={2}>{f.title}</T>
                        )}
                        <T v="footnote" color="ink2" numberOfLines={1}>{verse?.text ? [f.title, f.sub].filter(Boolean).join(" · ") : f.sub}</T>
                      </View>
                      <HeartButton on onToggle={() => void toggleFav(kind, f)} label={t("Remove {title} from favourites", { title: f.title })} />
                    </>
                  );
                  const rowStyle = [styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }];
                  return kind === "verses" ? (
                    <View key={String(f.id)} style={rowStyle}>{body}</View>
                  ) : (
                    <Press key={String(f.id)} onPress={() => openFav(kind, f)} scaleTo={0.985} style={rowStyle} accessibilityLabel={f.title}>
                      {body}
                    </Press>
                  );
                })}
              </View>
            ) : (
              <View style={[styles.hint, { borderColor: c.hairline }]}>
                <T v="footnote" color="ink3">{t(HINTS[kind])}</T>
              </View>
            )}
          </Rise>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { paddingHorizontal: 20, marginTop: -6, marginBottom: 22 },
  pad: { paddingHorizontal: 16, marginBottom: 22 },
  groupTitle: { marginLeft: 4, marginBottom: 8 },
  rows: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 10 },
  grow: { flex: 1, gap: 4 },
  hint: { borderWidth: 1, borderStyle: "dashed", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16 },
});
