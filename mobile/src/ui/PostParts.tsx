// Pieces of the staff app's Social posts pages (T33): the stage tag, and a platform's words
// with their copy button.
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { stageLabel } from "../lib/socialPosts.js";
import { copyWords } from "../platform/postShare";
import { haptic } from "../platform/haptics";
import { Card } from "./Card";
import { Copy } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";
import type { Palette } from "./tokens";

const TONES: Record<string, keyof Palette> = { neutral: "ink2", warning: "tint", success: "success", danger: "red" };

export function StageTag({ stage }: { stage: string }) {
  const { c } = useTheme();
  const label = stageLabel(stage);
  const tone = TONES[label.tone] ?? "ink2";
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: c[tone] }]} />
      <T v="caption" color={tone}>{label.text}</T>
    </View>
  );
}

export function Words({ platform, text }: { platform: "Facebook" | "WhatsApp"; text: string }) {
  const { c } = useTheme();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    if (!(await copyWords(text))) return;
    haptic.success();
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2500);
  };
  return (
    <Card style={styles.words}>
      <View style={styles.head}>
        <T v="headline" style={styles.flex}>{platform}</T>
        {text ? (
          <Press onPress={() => void copy()} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Copy the words for ${platform}`} style={styles.copy}>
            <Copy size={16} color={c.tint} />
            <T v="subhead" color="tint" accessibilityLiveRegion="polite">{copied ? "Copied" : "Copy"}</T>
          </Press>
        ) : null}
      </View>
      {text ? <T v="callout" selectable>{text}</T> : <T v="footnote" color="ink2">No words for {platform}.</T>}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tag: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  words: { padding: 18, gap: 10 },
  head: { flexDirection: "row", alignItems: "center" },
  copy: { flexDirection: "row", alignItems: "center", gap: 6 },
});
