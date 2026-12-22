// The app's languages as one list of choices (T38), used at first open and in You. Each row
// gives the language's own name, then its English name; languages not yet translated stay hidden
// until their catalog is filled in.
import { StyleSheet, View } from "react-native";
import { readyLanguages } from "../lib/i18n/index.js";
import { APP_KEYS } from "../lib/i18n/keys.js";
import { haptic } from "../platform/haptics";
import { useCardStyle } from "./Card";
import { Check } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";

export function LanguageList({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const { c } = useTheme();
  const card = useCardStyle();
  const visible = readyLanguages(APP_KEYS);
  return (
    <View style={[card, styles.list]} accessibilityRole="radiogroup">
      {visible.map((lang, i) => {
        const on = lang.code === value;
        const detail = lang.native !== lang.name ? lang.name : "";
        return (
          <Press
            key={lang.code}
            scaleTo={0.985}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={detail ? `${lang.native}. ${detail}` : lang.native}
            onPress={() => {
              haptic.select();
              onChange(lang.code);
            }}
            style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
          >
            <View style={styles.rowText}>
              <T v="headline">{lang.native}</T>
              {detail ? <T v="footnote" color="ink2">{detail}</T> : null}
            </View>
            <View style={[styles.tick, { borderColor: on ? c.switchOn : c.hairline, backgroundColor: on ? c.switchOn : "transparent" }]}>
              {on ? <Check size={14} color="#FFFFFF" weight="bold" /> : null}
            </View>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 14, gap: 12, minHeight: 56 },
  rowText: { flex: 1, gap: 2 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
