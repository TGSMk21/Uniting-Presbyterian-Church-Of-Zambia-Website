// The church's crest with its motto, as on the website (crest-logo.js): the crest picture,
// and the motto as real text in Cormorant, capitals, 0.09 em apart, 0.17 of the crest's height.
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { T } from "./Text";
import { useTheme } from "./theme";
import { fonts } from "./tokens";

const CREST = require("../../assets/crest.png");
const RATIO = 307 / 421;
export const MOTTO = "Nec tamen consumebatur";

type Props = { height?: number; motto?: boolean; twoLines?: boolean; mottoColor?: string };

export function Crest({ height = 56, motto = true, twoLines = false, mottoColor }: Props) {
  const { c } = useTheme();
  const size = Math.max(9, height * 0.17);
  return (
    <View
      style={[styles.wrap, { gap: height * 0.08 }]}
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
            lineHeight: size * 1.15,
            letterSpacing: size * 0.09,
            textTransform: "uppercase",
            textAlign: "center",
            color: mottoColor ?? c.ink,
          }}
          maxFontSizeMultiplier={1.2}
        >
          {twoLines ? "Nec tamen\nconsumebatur" : MOTTO}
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
