// Notices from the branch. A notice opens in place; opening it marks it read.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { sortAnnouncements } from "../lib/announcements.js";
import { dateLabel } from "../lib/favourites.js";
import { unreadOf } from "../lib/marks.js";
import { announcementsResource } from "../lib/resources.js";
import { useApp } from "../state/app";
import type { Notice } from "../state/types";
import { useResource } from "../state/useResource";
import { Empty, SavedNote } from "../ui/Bits";
import { useCardStyle } from "../ui/Card";
import { CaretDown, PushPin } from "../ui/icons";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";
import { useT } from "../state/language";

export default function Notices() {
  const { open: first } = useLocalSearchParams<{ open?: string }>();
  const { profile, marks, markRead } = useApp();
  const { c, reduceMotion } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const entry = useResource<{ announcements: Notice[] }>(profile.branchSlug ? announcementsResource(profile.branchSlug) : null);
  const rows = sortAnnouncements(entry.data?.announcements ?? []) as Notice[];
  const unread = new Set((unreadOf(rows, marks) as Notice[]).map((n) => String(n.id)));
  const [open, setOpen] = useState<string | null>(first ?? null);

  useEffect(() => {
    if (first) markRead(first);
  }, [first, markRead]);

  const toggle = (id: string) => {
    setOpen((now) => (now === id ? null : id));
    markRead(id);
  };

  return (
    <Screen title={t("Notices")} eyebrow={t("From your branch")} back onRefresh={entry.refresh}>
      <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />
      {rows.length ? (
        <View style={styles.pad}>
          {rows.map((n) => {
            const id = String(n.id);
            const isOpen = open === id;
            const paragraphs = String(n.body ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
            return (
              <Animated.View key={id} layout={reduceMotion ? undefined : LinearTransition.springify().damping(30).stiffness(260)} style={[card, styles.item]}>
                <Press
                  onPress={() => toggle(id)}
                  scaleTo={0.99}
                  style={styles.head}
                  accessibilityLabel={unread.has(id) ? t("New notice: {title}", { title: n.title }) : n.title}
                  accessibilityState={{ expanded: isOpen }}
                >
                  <View style={styles.grow}>
                    <View style={styles.meta}>
                      {unread.has(id) ? <View style={[styles.dot, { backgroundColor: c.red }]} /> : null}
                      {n.is_pinned ? (
                        <View style={styles.pin}>
                          <PushPin size={12} color={c.red} weight="fill" />
                          <T v="caption" color="red">{t("Pinned")}</T>
                        </View>
                      ) : null}
                      <T v="caption" color="ink2">{dateLabel(n.starts_on)}</T>
                    </View>
                    <T v="title2">{n.title}</T>
                    {!isOpen && n.body ? (
                      <T v="footnote" color="ink2" numberOfLines={2}>{String(n.body).split(/\n/)[0]}</T>
                    ) : null}
                  </View>
                  <View style={{ transform: [{ rotate: isOpen ? "180deg" : "0deg" }] }}>
                    <CaretDown size={16} color={c.ink3} weight="bold" />
                  </View>
                </Press>
                {isOpen ? (
                  <Animated.View entering={FadeIn.duration(200)} style={styles.body}>
                    {paragraphs.map((p, i) => (
                      <T key={i} v="readSmall" selectable style={styles.para}>{p}</T>
                    ))}
                  </Animated.View>
                ) : null}
              </Animated.View>
            );
          })}
        </View>
      ) : entry.status === "loading" ? null : (
        <Empty
          title={t("No notices right now")}
          text={entry.source === "offline" ? t("No notices are saved on this phone yet.") : t("News from your branch appears here when it's posted.")}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginHorizontal: 16, marginBottom: 14 },
  pad: { paddingHorizontal: 16, gap: 12 },
  item: { overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 18 },
  grow: { flex: 1, gap: 6 },
  meta: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pin: { flexDirection: "row", alignItems: "center", gap: 4 },
  body: { paddingHorizontal: 18, paddingBottom: 8, marginTop: -4 },
  para: { marginBottom: 12 },
});
