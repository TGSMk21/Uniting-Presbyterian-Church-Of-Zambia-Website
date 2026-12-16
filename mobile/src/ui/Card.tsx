import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Press } from "./Press";
import { useTheme } from "./theme";
import { radius } from "./tokens";

// The one card: Surface with a hairline edge and 18 point corners. No shadows: the page stays flat.
export function useCardStyle(): ViewStyle {
  const { c } = useTheme();
  return { backgroundColor: c.surface, borderRadius: radius.l, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline };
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
