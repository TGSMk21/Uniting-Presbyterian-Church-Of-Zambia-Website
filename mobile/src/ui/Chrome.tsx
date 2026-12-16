// The app's one material: frosted paper. Used by the tab bar and by page headers once
// content scrolls under them. Android blurs what is inside the nearest BlurTargetView.
import { BlurTargetView, BlurView } from "expo-blur";
import { createContext, useContext, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "./theme";

export type ViewRef = ComponentRef<typeof View>;
type Target = RefObject<ViewRef | null> | null;
const TargetContext = createContext<Target>(null);

export function BlurTarget({ target, children, style }: { target: RefObject<ViewRef | null>; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <TargetContext.Provider value={target}>
      <BlurTargetView ref={target} style={style}>
        {children}
      </BlurTargetView>
    </TargetContext.Provider>
  );
}

export function Material({ style, target }: { style?: StyleProp<ViewStyle>; target?: Target }) {
  const { c, scheme } = useTheme();
  const nearest = useContext(TargetContext);
  const blurTarget = target ?? nearest;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }, style]} pointerEvents="none">
      <BlurView
        style={StyleSheet.absoluteFill}
        intensity={Platform.OS === "android" ? 40 : 60}
        tint={scheme === "dark" ? "dark" : "light"}
        blurMethod="dimezisBlurViewSdk31Plus"
        blurTarget={blurTarget ?? undefined}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.chrome }]} />
    </View>
  );
}
