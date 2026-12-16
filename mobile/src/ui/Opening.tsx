// The opening, on every launch: a pen traces the cross, the navy flames rise, the red flames
// sweep up, the cross fills, and the motto appears beneath on two short lines, as on the
// website. Then the crest fades, and only after it has gone does the paper lift to show the
// app, which has loaded underneath. With reduce motion the finished crest shows briefly.
// It is drawn before fonts and saved settings are read, so it follows the phone's light or
// dark setting, like the splash it replaces.
import { useEffect, useState } from "react";
import { StyleSheet, useColorScheme, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  useReducedMotion,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { CREST_SIZE, CROSS, NAVY, RED, WHITE } from "./crestPaths";
import { fonts, palettes, spring } from "./tokens";

const CREST_NAVY = "#1C266D";
const CREST_RED = "#CE2B26";
const PEN_LENGTH = 830; // the length of the cross's outline, measured from crestPaths

// Seconds from the start.
export const DRAW = { pen: 0.95, navy: 0.45, red: 0.72, fill: 0.92, motto: 1.0, done: 1.8, exit: 0.6 };
// Each flame rises from its own base: [centre x, bottom y] in crest units.
const NAVY_BASE = [[92, 264], [41, 212], [150, 212], [150, 87], [41, 87]];
const RED_BASE = [[30, 262], [161, 262]];

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ease = Easing.bezier(0.65, 0, 0.35, 1);

type Props = {
  onDone: () => void;
  onFirstFrame?: () => void;
  fontsReady: boolean;
  appReady: boolean; // the page underneath has drawn; the opening waits for it before lifting
  height?: number;
};

export function Opening({ onDone, onFirstFrame, fontsReady, appReady, height = 132 }: Props) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const c = palettes[scheme];
  const reduceMotion = useReducedMotion();
  const width = (height * CREST_SIZE.width) / CREST_SIZE.height;
  const k = height / CREST_SIZE.height;

  const navy = [useSharedValue(0), useSharedValue(0), useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const red = [useSharedValue(0), useSharedValue(0)];
  const fill = useSharedValue(0);
  const pen = useSharedValue(0);
  const penFade = useSharedValue(1);
  const motto = useSharedValue(0);
  const leave = useSharedValue(0);
  const [drawn, setDrawn] = useState(false);
  const [late, setLate] = useState(false);

  // Lift away once the crest is drawn and the app is ready, or after 8 seconds whatever happens.
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 8000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!drawn || !(appReady || late)) return;
    leave.set(withTiming(1, { duration: DRAW.exit * 1000, easing: Easing.inOut(Easing.cubic) }, (ok) => ok && runOnJS(onDone)()));
  }, [drawn, appReady, late, leave, onDone]);

  useEffect(() => {
    const ms = (s: number) => Math.round(s * 1000);
    const finish = () => setDrawn(true);
    if (reduceMotion) {
      [...navy, ...red, fill, motto].forEach((v) => v.set(1));
      penFade.set(0);
      const t = setTimeout(finish, 650);
      return () => clearTimeout(t);
    }
    const rise = spring(0.62, 0.86);
    pen.set(withTiming(1, { duration: ms(DRAW.pen), easing: ease }));
    navy.forEach((v, i) => v.set(withDelay(ms(DRAW.navy + i * 0.05), withSpring(1, rise))));
    red.forEach((v, i) => v.set(withDelay(ms(DRAW.red + i * 0.07), withSpring(1, rise))));
    fill.set(withDelay(ms(DRAW.fill), withTiming(1, { duration: 320, easing: ease })));
    penFade.set(withDelay(ms(DRAW.fill + 0.1), withTiming(0, { duration: 300 })));
    motto.set(withDelay(ms(DRAW.motto), withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) })));
    const t = setTimeout(finish, ms(DRAW.done));
    return () => clearTimeout(t);
    // The opening runs once, when it mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The crest is gone by the time the paper starts to clear, so it never floats over the page.
  const sheet = useAnimatedStyle(() => ({ opacity: leave.value < 0.5 ? 1 : 2 - leave.value * 2 }));
  const crest = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - leave.value * 2),
    transform: [{ scale: 1 - leave.value * 0.08 }],
  }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const mottoStyle = useAnimatedStyle(() => ({
    opacity: motto.value,
    transform: [{ translateY: (1 - motto.value) * 6 }],
  }));
  const penProps = useAnimatedProps(() => ({
    strokeDashoffset: PEN_LENGTH * (1 - pen.value),
    strokeOpacity: penFade.value,
  }));

  const box = `0 0 ${CREST_SIZE.width} ${CREST_SIZE.height}`;
  const layer = { width, height };
  const ink = scheme === "dark" ? "#F2EEE7" : "#182868";

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.sheet, { backgroundColor: c.paper }, sheet]}
      onLayout={onFirstFrame}
      accessible
      accessibilityLabel="Uniting Presbyterian Church in Zambia"
    >
      <Animated.View style={[styles.centre, crest]}>
        <View style={layer}>
          {NAVY.map((d, i) => (
            <Flame key={`n${i}`} d={d} color={CREST_NAVY} v={navy[i]} base={NAVY_BASE[i]} k={k} box={box} size={layer} />
          ))}
          {RED.map((d, i) => (
            <Flame key={`r${i}`} d={d} color={CREST_RED} v={red[i]} base={RED_BASE[i]} k={k} box={box} size={layer} />
          ))}
          <Animated.View style={[StyleSheet.absoluteFill, fillStyle]}>
            <Svg width={width} height={height} viewBox={box}>
              {CROSS.map((d, i) => <Path key={`c${i}`} d={d} fill="#141414" />)}
              {WHITE.map((d, i) => <Path key={`w${i}`} d={d} fill="#FFFFFF" />)}
            </Svg>
          </Animated.View>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width={width} height={height} viewBox={box}>
              <AnimatedPath
                d={CROSS[0]}
                fill="none"
                stroke={ink}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[PEN_LENGTH, PEN_LENGTH]}
                animatedProps={penProps}
              />
            </Svg>
          </View>
        </View>
        <Animated.Text
          style={[styles.motto, { color: c.ink2, fontFamily: fontsReady ? fonts.motto : "serif" }, mottoStyle]}
          maxFontSizeMultiplier={1.2}
        >
          {"NEC TAMEN\nCONSUMEBATUR"}
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

type FlameProps = {
  d: string;
  color: string;
  v: SharedValue<number>;
  base: number[];
  k: number;
  box: string;
  size: { width: number; height: number };
};

function Flame({ d, color, v, base, k, box, size }: FlameProps) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, v.value * 1.6),
    transform: [{ translateY: (1 - v.value) * 10 }, { scaleY: 0.55 + 0.45 * v.value }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [base[0] * k, base[1] * k, 0] }, style]}>
      <Svg width={size.width} height={size.height} viewBox={box}>
        <Path d={d} fill={color} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { zIndex: 100, elevation: 100, alignItems: "center", justifyContent: "center" },
  centre: { alignItems: "center", gap: 14 },
  motto: {
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 1.3,
    textAlign: "center",
  },
});
