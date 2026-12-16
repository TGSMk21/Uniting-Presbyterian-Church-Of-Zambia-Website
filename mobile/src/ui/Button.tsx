import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";
import { radius } from "./tokens";

type Props = {
  label: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "quiet" | "onDeep";
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

// Pill buttons. One primary action per screen; the rest are secondary or quiet.
export function Button({ label, onPress, kind = "primary", icon, busy, disabled, small, style, accessibilityHint }: Props) {
  const { c } = useTheme();
  const bg = { primary: c.primary, secondary: c.sunken, quiet: "transparent", onDeep: c.onDeep }[kind];
  const fg = { primary: c.onPrimary, secondary: c.ink, quiet: c.tint, onDeep: c.deep }[kind];
  return (
    <Press
      onPress={onPress}
      disabled={disabled || busy}
      feedback="tap"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={[
        styles.base,
        small && styles.small,
        kind === "quiet" && styles.quiet,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <T v={small ? "subhead" : "button"} style={{ color: fg }}>
            {label}
          </T>
        </View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 54, paddingHorizontal: 26, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  small: { minHeight: 40, paddingHorizontal: 18 },
  quiet: { paddingHorizontal: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
