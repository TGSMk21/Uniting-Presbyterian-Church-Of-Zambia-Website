// Two or three views of one page (Sermons / Daily messages). The selection slides on a spring.
import { useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import { haptic } from "../platform/haptics";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";
import { springs } from "./tokens";

type Option<K extends string> = { key: K; label: string };

export function Segmented<K extends string>({ options, value, onChange }: { options: Option<K>[]; value: K; onChange: (k: K) => void }) {
  const { c, scheme, reduceMotion } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const segment = width ? (width - 6) / options.length : 0;
  const thumb = useAnimatedStyle(() => ({
    width: segment,
    transform: [{ translateX: reduceMotion ? withTiming(index * segment, { duration: 0 }) : withSpring(index * segment, springs.default) }],
  }));
  return (
    <View
      style={[styles.track, { backgroundColor: c.sunken }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
    >
      {width > 0 && (
        <Animated.View
          style={[
            styles.thumb,
            { backgroundColor: scheme === "dark" ? "#2A2E3B" : c.surface },
            scheme === "light" && { boxShadow: "0px 1px 3px rgba(20,24,58,0.12)" },
            thumb,
          ]}
        />
      )}
      {options.map((o) => (
        <Press
          key={o.key}
          style={styles.option}
          scaleTo={0.96}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.key === value }}
          accessibilityLabel={o.label}
          onPress={() => {
            if (o.key !== value) {
              haptic.select();
              onChange(o.key);
            }
          }}
        >
          <T v="subhead" color={o.key === value ? "ink" : "ink2"}>{o.label}</T>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: 12, padding: 3, height: 40 },
  thumb: { position: "absolute", top: 3, bottom: 3, left: 3, borderRadius: 9 },
  option: { flex: 1, alignItems: "center", justifyContent: "center" },
});
