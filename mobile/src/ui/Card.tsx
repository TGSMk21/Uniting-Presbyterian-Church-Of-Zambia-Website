import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Press } from "./Press";
import { useTheme } from "./theme";
import { radius } from "./tokens";

// The one card: Surface, 20 point corners, a soft shadow in light and a hairline in dark.
export function useCardStyle(): ViewStyle {
  const { c, scheme } = useTheme();
  return scheme === "light"
    ? { backgroundColor: c.surface, borderRadius: radius.l, boxShadow: "0px 1px 2px rgba(20,24,58,0.05), 0px 8px 24px rgba(20,24,58,0.06)" }
    : { backgroundColor: c.surface, borderRadius: radius.l, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline };
}

type Props = { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string };

export function Card({ children, style, onPress, accessibilityLabel }: Props) {
  const card = useCardStyle();
  if (onPress) {
    return (
      <Press onPress={onPress} accessibilityLabel={accessibilityLabel} scaleTo={0.98} style={[card, style]}>
        {children}
      </Press>
    );
  }
  return <View style={[card, style]}>{children}</View>;
}
