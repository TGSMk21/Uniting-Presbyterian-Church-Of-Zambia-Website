// A touchable that answers on touch-down: it settles to 97% on a fast spring and
// returns on a critically damped one. With reduce motion it dims instead.
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { haptic } from "../platform/haptics";
import { useTheme } from "./theme";
import { springs } from "./tokens";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  feedback?: "tap" | "select" | false;
};

export function Press({ style, scaleTo = 0.97, feedback = false, onPressIn, onPressOut, onPress, children, ...rest }: Props) {
  const { reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  const dim = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: dim.value }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      onPressIn={(e) => {
        if (reduceMotion) dim.set(withTiming(0.6, { duration: 80 }));
        else scale.set(withSpring(scaleTo, springs.press));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (reduceMotion) dim.set(withTiming(1, { duration: 160 }));
        else scale.set(withSpring(1, springs.default));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback === "tap") haptic.tap();
        if (feedback === "select") haptic.select();
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
