// The tab bar, as in the Claude app: four filled icons on the page's paper, no labels on
// screen (each tab is still named for screen readers), and a soft rounded pill behind the
// current one. The pill grows in on a spring and the phone ticks once when the tab changes.
import type { TabTriggerSlotProps } from "expo-router/ui";
import { forwardRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "../platform/haptics";
import { BookOpenText, CalendarDots, MusicNotesSimple, SunHorizon } from "./icons";
import { TAB_HEIGHT } from "./layout";
import { useTheme } from "./theme";
import { springs } from "./tokens";

type ViewType = ComponentRef<typeof View>;

export const TABS = [
  { name: "index", href: "/", label: "Today", Icon: SunHorizon },
  { name: "sermons", href: "/sermons", label: "Sermons", Icon: BookOpenText },
  { name: "events", href: "/events", label: "Events", Icon: CalendarDots },
  { name: "hymns", href: "/hymns", label: "Hymns", Icon: MusicNotesSimple },
] as const;

type BarProps = { children?: ReactNode };

// A plain bar on the page's own paper with a hairline above it: no glass, no floating pill.
export const TabBar = forwardRef<ViewType, BarProps>(function TabBar({ children, ...rest }, ref) {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  return (
    <View
      {...rest}
      ref={ref}
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: insets.bottom, backgroundColor: c.paper }]}
    >
      {children}
    </View>
  );
});

type ButtonProps = TabTriggerSlotProps & { label: string; Icon: (typeof TABS)[number]["Icon"] };

export const TabButton = forwardRef<ViewType, ButtonProps>(function TabButton({ isFocused, label, Icon, onPress, ...rest }, ref) {
  const { c, scheme, reduceMotion } = useTheme();
  const on = !!isFocused;
  const pill = useAnimatedStyle(() => ({
    opacity: reduceMotion ? withTiming(on ? 1 : 0, { duration: 120 }) : withSpring(on ? 1 : 0, springs.default),
    transform: [{ scale: reduceMotion ? 1 : withSpring(on ? 1 : 0.8, springs.snap) }],
  }));
  return (
    <Pressable
      {...rest}
      ref={ref}
      onPress={(e) => {
        if (!on) haptic.select();
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={styles.button}
    >
      <Animated.View
        style={[styles.pill, { backgroundColor: scheme === "dark" ? "rgba(238,235,228,0.08)" : "rgba(28,27,24,0.06)" }, pill]}
      />
      <Icon size={26} color={on ? c.ink : c.ink3} weight="fill" />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  bar: { flexDirection: "row", paddingHorizontal: 12 },
  button: { flex: 1, height: TAB_HEIGHT, alignItems: "center", justifyContent: "center" },
  pill: { position: "absolute", width: 64, height: 44, borderRadius: 22 },
});
