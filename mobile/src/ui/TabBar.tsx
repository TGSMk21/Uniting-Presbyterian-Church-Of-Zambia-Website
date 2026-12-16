// The tab bar: four tabs named for what is in them, on the page's paper. The phone ticks once
// when the tab changes.
import type { TabTriggerSlotProps } from "expo-router/ui";
import { forwardRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "../platform/haptics";
import { BookOpenText, CalendarDots, MusicNotesSimple, SunHorizon } from "./icons";
import { TAB_HEIGHT } from "./layout";
import { T } from "./Text";
import { useTheme } from "./theme";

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
      style={[styles.bar, { paddingBottom: insets.bottom, backgroundColor: c.paper, borderTopColor: c.hairline }]}
    >
      {children}
    </View>
  );
});

type ButtonProps = TabTriggerSlotProps & { label: string; Icon: (typeof TABS)[number]["Icon"] };

export const TabButton = forwardRef<ViewType, ButtonProps>(function TabButton({ isFocused, label, Icon, onPress, ...rest }, ref) {
  const { c } = useTheme();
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
      <Icon size={23} color={color} weight={isFocused ? "fill" : "regular"} />
      <T v="tab" style={{ color }}>{label}</T>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  button: { flex: 1, height: TAB_HEIGHT, alignItems: "center", justifyContent: "center", gap: 3 },
});
