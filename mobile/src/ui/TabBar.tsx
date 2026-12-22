// The tab bar: four filled icons (Today, Bible, Sermons and hymns, Give; Events moved to the
// calendar button on Today in T39) on the page's paper, each with its name underneath so people
// can find their way, and a soft rounded pill behind the current icon (as in the Claude app).
// The pill grows in on a spring and the phone ticks once when the tab changes.
import type { TabTriggerSlotProps } from "expo-router/ui";
import { forwardRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { msg } from "../lib/i18n/index.js";
import { haptic } from "../platform/haptics";
import { useT } from "../state/language";
import { BibleIcon } from "./BibleIcon";
import { HymnBook } from "./HymnBookIcon";
import { HandHeart, SunHorizon } from "./icons";
import { TAB_HEIGHT } from "./layout";
import { useTheme } from "./theme";
import { springs, type as typeRamp } from "./tokens";

type ViewType = ComponentRef<typeof View>;

export const TABS = [
  { name: "index", href: "/", label: msg("Today"), Icon: SunHorizon },
  { name: "bible", href: "/bible", label: msg("Bible"), Icon: BibleIcon },
  { name: "sermons", href: "/sermons", label: msg("Sermons and hymns"), Icon: HymnBook },
  { name: "give", href: "/give", label: msg("Give"), Icon: HandHeart },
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

export const TabButton = forwardRef<ViewType, ButtonProps>(function TabButton({ isFocused, label: english, Icon, onPress, ...rest }, ref) {
  const { c, scheme, reduceMotion } = useTheme();
  const label = useT()(english);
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
      <View style={styles.iconWrap}>
        <Animated.View
          style={[styles.pill, { backgroundColor: scheme === "dark" ? "rgba(238,235,228,0.1)" : "rgba(28,27,24,0.07)" }, pill]}
        />
        <Icon size={24} color={on ? c.ink : c.ink3} weight="fill" />
      </View>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={[typeRamp.tab, styles.label, { color: on ? c.ink : c.ink2 }]}
        importantForAccessibility="no"
      >
        {label}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  bar: { flexDirection: "row", paddingHorizontal: 4 },
  // Each tab grows from the width of its own name, so "Sermons and hymns" is never cut short.
  button: { flexGrow: 1, flexBasis: "auto", height: TAB_HEIGHT, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  iconWrap: { width: 60, height: 32, alignItems: "center", justifyContent: "center" },
  pill: { position: "absolute", width: 60, height: 32, borderRadius: 16 },
  label: { marginTop: 4, textAlign: "center" },
});
