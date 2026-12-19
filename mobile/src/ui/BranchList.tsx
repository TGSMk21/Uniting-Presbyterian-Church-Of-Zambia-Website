// Choosing a branch: a search field over the whole list. Used by Welcome and Profile.
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { haptic } from "../platform/haptics";
import { useT } from "../state/language";
import type { Branch } from "../state/app";
import { useCardStyle } from "./Card";
import { Field } from "./Field";
import { Check, MagnifyingGlass } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";

export function shortName(name: string) {
  return name.replace(/\s+Presbyterian Church/i, "").replace(/^,\s*/, "");
}

export function BranchList({ branches, value, onChange }: { branches: Branch[]; value: string; onChange: (slug: string) => void }) {
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? branches.filter((b) => b.name.toLowerCase().includes(needle)) : branches;
  }, [branches, q]);
  return (
    <View style={styles.wrap}>
      <Field
        value={q}
        onChangeText={setQ}
        placeholder={t("Search branches")}
        accessibilityLabel={t("Search branches")}
        autoCorrect={false}
        returnKeyType="search"
        icon={<MagnifyingGlass size={18} color={c.ink3} />}
      />
      <View style={[card, styles.list]} accessibilityRole="radiogroup">
        {shown.length === 0 ? (
          <T v="callout" color="ink2" style={styles.none}>{t("No branch matches \"{search}\". Check the spelling, or ask the church office.", { search: q.trim() })}</T>
        ) : (
          shown.map((b, i) => {
            const on = b.slug === value;
            return (
              <Press
                key={b.slug}
                scaleTo={0.985}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={b.name}
                onPress={() => {
                  haptic.select();
                  onChange(b.slug);
                }}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
              >
                <View style={styles.rowText}>
                  <T v="headline">{shortName(b.name)}</T>
                  <T v="footnote" color="ink2">{b.name}</T>
                </View>
                <View style={[styles.tick, { borderColor: on ? c.switchOn : c.hairline, backgroundColor: on ? c.switchOn : "transparent" }]}>
                  {on ? <Check size={14} color="#FFFFFF" weight="bold" /> : null}
                </View>
              </Press>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  list: { overflow: "hidden" },
  none: { padding: 18 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 14, gap: 12 },
  rowText: { flex: 1, gap: 2 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
