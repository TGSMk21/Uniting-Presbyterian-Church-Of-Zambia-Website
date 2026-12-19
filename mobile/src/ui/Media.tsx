// Video pictures and the crest pressed into navy. A sermon's picture comes from YouTube;
// until it loads (or offline) the panel shows the crest embossed, never a grey box.
import { Image } from "expo-image";
import { StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";
import { formatDuration } from "../lib/events.js";
import { useT } from "../state/language";
import { Play } from "./icons";
import { T } from "./Text";
import { useTheme } from "./theme";

const CREST = require("../../assets/crest.png");

export function Emboss({ height = 160, style, opacity = 0.07 }: { height?: number; style?: StyleProp<ImageStyle>; opacity?: number }) {
  return (
    <Image
      source={CREST}
      tintColor="#FFFFFF"
      style={[{ height, width: height * (307 / 421), opacity, position: "absolute" }, style]}
      contentFit="contain"
      accessible={false}
    />
  );
}

export function thumbUrl(videoId?: string) {
  return videoId ? `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg` : null;
}

export function VideoPicture({
  videoId, duration, radius = 16, big, live, style,
}: { videoId?: string; duration?: string; radius?: number; big?: boolean; live?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const t = useT();
  const uri = thumbUrl(videoId);
  const length = formatDuration(duration);
  return (
    <View style={[styles.frame, { borderRadius: radius, backgroundColor: c.deep }, style]}>
      <Emboss height={big ? 120 : 64} style={styles.emboss} opacity={0.06} />
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} recyclingKey={uri} /> : null}
      <View style={[styles.play, big && styles.playBig]}>
        <Play size={big ? 26 : 16} color="#FFFFFF" weight="fill" />
      </View>
      {live ? (
        <View style={[styles.chip, { backgroundColor: c.red }]}>
          <T v="label" style={styles.chipText}>{t("Live")}</T>
        </View>
      ) : length ? (
        <View style={[styles.chip, styles.chipDark]}>
          <T v="caption" style={styles.chipText}>{length}</T>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { aspectRatio: 16 / 9, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  emboss: { right: 14, top: 12 },
  play: {
    width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(8,10,24,0.45)", borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", paddingLeft: 2,
  },
  playBig: { width: 64, height: 64, borderRadius: 32, paddingLeft: 3 },
  chip: { position: "absolute", right: 10, bottom: 10, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 },
  chipDark: { backgroundColor: "rgba(8,10,24,0.72)" },
  chipText: { color: "#FFFFFF" },
});
