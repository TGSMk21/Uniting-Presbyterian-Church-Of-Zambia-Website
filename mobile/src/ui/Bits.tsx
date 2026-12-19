// Small shared pieces: section heads, the heart, date stamps, empty states, the saved note,
// entrance motion, the person's initial and the events button with its badge.
import { useEffect, type ReactNode } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { badgeText } from "../lib/events.js";
import { shortMonth, tn } from "../lib/i18n/index.js";
import { savedNoteText } from "../lib/notes.js";
import { haptic } from "../platform/haptics";
import { useLanguage } from "../state/language";
import { Button } from "./Button";
import { CrestMark } from "./Crest";
import { CalendarDots, Heart } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";
import { fonts } from "./tokens";

export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHead}>
      <T v="title2" accessibilityRole="header">{title}</T>
      {action && onAction ? (
        <Press onPress={onAction} hitSlop={10} accessibilityLabel={`${action}: ${title}`}>
          <T v="subhead" color="tint">{action}</T>
        </Press>
      ) : null}
    </View>
  );
}

export function HeartButton({ on, onToggle, label, light }: { on: boolean; onToggle: () => void; label: string; light?: boolean }) {
  const { c } = useTheme();
  const color = on ? c.red : light ? c.onDeep2 : c.ink3;
  return (
    <Press
      onPress={() => {
        haptic.toggle(!on);
        onToggle();
      }}
      scaleTo={0.85}
      hitSlop={10}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={styles.heart}
    >
      <Heart size={22} color={color} weight={on ? "fill" : "regular"} />
    </Press>
  );
}

// A date set like a tear-off calendar leaf: the month in red capitals, the day in the serif.
export function DateStamp({ iso, tone = "plain", size = 52 }: { iso: string; tone?: "plain" | "today" | "past"; size?: number }) {
  const { c } = useTheme();
  const { lang } = useLanguage();
  const [, m, d] = iso.split("-").map(Number);
  const today = tone === "today";
  return (
    <View
      style={[
        styles.stamp,
        { width: size, height: size + 4, backgroundColor: today ? c.red : c.sunken, opacity: tone === "past" ? 0.55 : 1 },
      ]}
      accessible={false}
    >
      <T v="label" style={{ color: today ? "#FFFFFF" : c.red, fontSize: 10, letterSpacing: 1.2 }}>{shortMonth((m || 1) - 1, lang)}</T>
      <T v="title" style={{ color: today ? "#FFFFFF" : c.ink, fontSize: size * 0.5, lineHeight: size * 0.56 }}>{d}</T>
    </View>
  );
}

export function Empty({ title, text, action, onAction }: { title: string; text?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <CrestMark height={44} />
      <T v="title2" center style={styles.emptyTitle}>{title}</T>
      {text ? <T v="callout" color="ink2" center>{text}</T> : null}
      {action && onAction ? <Button label={action} kind="secondary" small onPress={onAction} style={styles.emptyAction} /> : null}
    </View>
  );
}

type Entry = { status: string; error: string | null; source: string } | null | undefined;

// "Saved on this phone", "waking up" or "couldn't reach": one calm line, only when it matters.
export function SavedNote({ entry, onRetry, style }: { entry: Entry; onRetry?: () => void; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { t } = useLanguage();
  const text = savedNoteText(entry);
  if (!text) return null;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.note, { backgroundColor: c.sunken }, style]}>
      <T v="footnote" color="ink2" style={styles.noteText}>{text}</T>
      {entry?.source === "offline" && onRetry ? <Button label={t("Try again")} kind="quiet" small onPress={onRetry} /> : null}
    </Animated.View>
  );
}

// Sections rise into place once, 60 ms apart. With reduce motion they simply appear.
// The web preview skips it: Reanimated's web entering animations leave stale paint behind
// in a scrolled page, and the web build is only for previews.
export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = useTheme();
  if (reduceMotion || Platform.OS === "web") return <View style={style}>{children}</View>;
  return (
    <Animated.View entering={FadeInDown.duration(520).delay(60 * i).withInitialValues({ transform: [{ translateY: 14 }] })} style={style}>
      {children}
    </Animated.View>
  );
}

export function Initial({ name, onPress, size = 38 }: { name: string; onPress?: () => void; size?: number }) {
  const { c } = useTheme();
  const { t } = useLanguage();
  const letter = (name.trim()[0] ?? "").toUpperCase();
  const body = (
    <View style={[styles.initial, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.navy }]}>
      <T style={{ color: "#FFFFFF", fontFamily: "CormorantGaramond_600SemiBold", fontSize: size * 0.5, lineHeight: size * 0.6 }}>{letter || "·"}</T>
    </View>
  );
  if (!onPress) return body;
  return (
    <Press onPress={onPress} accessibilityLabel={t("You: profile, favourites, giving and settings")} hitSlop={8} feedback="tap">
      {body}
    </Press>
  );
}

// The calendar button that opens Events from Today (T39), with a red count of events the
// member has not seen yet. The count rides on the button's corner, ringed in the page's paper.
export function EventsButton({ count, onPress }: { count: number; onPress: () => void }) {
  const { c, scheme } = useTheme();
  const { t } = useLanguage();
  const text = badgeText(count);
  const label = count > 0 ? tn(count, "Events, 1 new event", "Events, {count} new events") : t("Events");
  return (
    <Press onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={8} feedback="tap" testID="events-button">
      <View style={[styles.eventsButton, { backgroundColor: c.sunken }]}>
        <CalendarDots size={21} color={c.ink} weight="regular" />
      </View>
      {text ? (
        <View
          style={[styles.badge, { backgroundColor: c.red, borderColor: c.paper }]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <T style={[styles.badgeText, { color: scheme === "dark" ? "#1B1A17" : "#FFFFFF" }]} maxFontSizeMultiplier={1.2}>{text}</T>
        </View>
      ) : null}
    </Press>
  );
}

export function useOnce(effect: () => void) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(effect, []);
}

const styles = StyleSheet.create({
  eventsButton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute", top: -5, right: -6, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2,
    paddingHorizontal: 4, alignItems: "center", justifyContent: "center",
  },
  badgeText: { fontFamily: fonts.uiSemi, fontSize: 11, lineHeight: 13, fontVariant: ["tabular-nums"] },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 4, marginBottom: 12 },
  heart: { padding: 4 },
  stamp: { borderRadius: 12, alignItems: "center", justifyContent: "center", paddingTop: 2 },
  empty: { alignItems: "center", paddingHorizontal: 36, paddingVertical: 40, gap: 8 },
  emptyTitle: { marginTop: 10 },
  emptyAction: { marginTop: 12 },
  note: { marginHorizontal: 20, marginBottom: 16, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  noteText: { lineHeight: 19 },
  initial: { alignItems: "center", justifyContent: "center" },
});
