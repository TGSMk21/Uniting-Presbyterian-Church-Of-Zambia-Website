// The floating tab bar: a pill of frosted paper over the page, four tabs named for what is in
// them. The selection slides on a spring and the phone ticks once.
import { useSegments } from "expo-router";
import type { TabTriggerSlotProps } from "expo-router/ui";
import { forwardRef, useState, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "../platform/haptics";
import { Material, type ViewRef as ViewType } from "./Chrome";
import { BookOpenText, CalendarDots, MusicNotesSimple, SunHorizon } from "./icons";
import { TAB_GAP, TAB_HEIGHT } from "./layout";
import { T } from "./Text";
import { useTheme } from "./theme";
import { springs } from "./tokens";

export const TABS = [
  { name: "index", href: "/", label: "Today", Icon: SunHorizon },
  { name: "sermons", href: "/sermons", label: "Sermons", Icon: BookOpenText },
  { name: "events", href: "/events", label: "Events", Icon: CalendarDots },
  { name: "hymns", href: "/hymns", label: "Hymns", Icon: MusicNotesSimple },
] as const;

export function activeTabIndex(segments: string[]) {
  const last = segments[1] ?? "index";
  const i = TABS.findIndex((t) => t.name === last);
  return i < 0 ? 0 : i;
}

type BarProps = { children?: ReactNode; target?: RefObject<ViewType | null> };

export const FloatingBar = forwardRef<ViewType, BarProps>(function FloatingBar({ children, target, ...rest }, ref) {
  const insets = useSafeAreaInsets();
  const { c, scheme, reduceMotion } = useTheme();
  const segments = useSegments() as string[];
  const index = activeTabIndex(segments);
  const [width, setWidth] = useState(0);
  const slot = width ? (width - 12) / TABS.length : 0;
  const pill = useAnimatedStyle(() => ({
    width: slot,
    transform: [{ translateX: reduceMotion ? withTiming(index * slot, { duration: 120 }) : withSpring(index * slot, springs.snap) }],
  }));
  return (
    <View
      {...rest}
      ref={ref}
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: insets.bottom + TAB_GAP }]}
    >
      <View
        style={[
          styles.bar,
          { borderColor: c.hairline },
          scheme === "light" ? { boxShadow: "0px 10px 30px rgba(20,24,58,0.14), 0px 1px 2px rgba(20,24,58,0.06)" } : { boxShadow: "0px 10px 30px rgba(0,0,0,0.5)" },
        ]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
      >
        <Material style={{ borderRadius: 32 }} target={target} />
        {width > 0 && (
          <Animated.View
            style={[styles.pill, { backgroundColor: scheme === "dark" ? "rgba(242,238,231,0.10)" : "rgba(24,40,104,0.08)" }, pill]}
          />
        )}
        {children}
      </View>
    </View>
  );
});

type ButtonProps = TabTriggerSlotProps & { label: string; Icon: (typeof TABS)[number]["Icon"] };

export const TabButton = forwardRef<ViewType, ButtonProps>(function TabButton({ isFocused, label, Icon, onPress, ...rest }, ref) {
  const { c, scheme } = useTheme();
  const color = isFocused ? c.ink : c.ink3;
  return (
    <Pressable
      {...rest}
      ref={ref}
      onPress={(e) => {
        if (!isFocused) haptic.select();
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      accessibilityLabel={label}
      style={styles.button}
    >
      <Icon size={24} color={isFocused ? (scheme === "dark" ? c.ink : c.navy) : color} weight={isFocused ? "fill" : "regular"} />
      <T v="tab" style={{ color: isFocused ? c.ink : c.ink3 }}>{label}</T>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bar: {
    width: "88%",
    maxWidth: 420,
    height: TAB_HEIGHT,
    borderRadius: 32,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pill: { position: "absolute", left: 6, top: 6, bottom: 6, borderRadius: 26 },
  button: { flex: 1, height: "100%", alignItems: "center", justifyContent: "center", gap: 3 },
});
