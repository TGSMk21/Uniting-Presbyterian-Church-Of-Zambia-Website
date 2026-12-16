// The church's crest with its motto, as in the website's top bar (crest-logo.js, .nav-crest):
// the crest picture, and the motto as real text in Cormorant capitals on two short lines,
// small and quiet under it. The motto never grows past 11 points.
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { T } from "./Text";
import { useTheme } from "./theme";
import { fonts } from "./tokens";

const CREST = require("../../assets/crest.png");
const RATIO = 307 / 421;
export const MOTTO = "Nec tamen consumebatur";

type Props = { height?: number; motto?: boolean; mottoColor?: string };

export function mottoSize(height: number) {
  return Math.min(11, Math.max(8, Math.round(height * 0.13 * 2) / 2));
}

export function Crest({ height = 56, motto = true, mottoColor }: Props) {
  const { c } = useTheme();
  const size = mottoSize(height);
  return (
    <View
      style={[styles.wrap, { gap: Math.max(5, height * 0.08) }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={motto ? `Church crest: ${MOTTO}` : "Church crest"}
    >
      <Image source={CREST} style={{ height, width: height * RATIO }} contentFit="contain" />
      {motto ? (
        <T
          style={{
            fontFamily: fonts.motto,
            fontSize: size,
            lineHeight: Math.round(size * 1.2),
            letterSpacing: size * 0.09,
            textTransform: "uppercase",
            textAlign: "center",
            color: mottoColor ?? c.ink2,
          }}
          maxFontSizeMultiplier={1.2}
        >
          {"Nec tamen\nconsumebatur"}
        </T>
      ) : null}
    </View>
  );
}

// The crest alone, small, for empty states and the waiting screen.
export function CrestMark({ height = 40, faded = false, tint }: { height?: number; faded?: boolean; tint?: string }) {
  return (
    <Image
      source={CREST}
      tintColor={tint}
      style={{ height, width: height * RATIO, opacity: faded ? 0.9 : 1 }}
      contentFit="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({ wrap: { alignItems: "center" } });
