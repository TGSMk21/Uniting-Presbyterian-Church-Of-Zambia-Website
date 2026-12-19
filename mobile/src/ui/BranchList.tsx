// Choosing a branch: "Find the nearest branch to me" (T42), then a search field over the whole
// list. Used by Welcome, Profile, Give and staff pickers; only Welcome and Profile offer the
// nearest branch.
import { useMemo, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { byDistance, distanceWords, locationProblem, nearestBranch } from "../lib/nearest.js";
import { haptic } from "../platform/haptics";
import { findMe, openSettings, type Place } from "../platform/location";
import { useT } from "../state/language";
import type { Branch } from "../state/app";
import { Button } from "./Button";
import { useCardStyle } from "./Card";
import { Field } from "./Field";
import { Check, MagnifyingGlass, NavigationArrow } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";

export function shortName(name: string) {
  return name.replace(/\s+Presbyterian Church/i, "").replace(/^,\s*/, "");
}

type Placed = Branch & { km: number | null };
type Props = { branches: Branch[]; value: string; onChange: (slug: string) => void; findNearest?: boolean };

export function BranchList({ branches, value, onChange, findNearest = false }: Props) {
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [q, setQ] = useState("");
  const [place, setPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<{ text: string; settings: boolean } | null>(null);

  // Once the phone's place is known, the list is nearest first with each distance.
  const ordered: Placed[] = useMemo(() => (place ? byDistance(branches, place) : branches.map((b) => ({ ...b, km: null }))), [branches, place]);
  const nearest: Placed | null = useMemo(() => (place ? nearestBranch(branches, place) : null), [branches, place]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? ordered.filter((b) => b.name.toLowerCase().includes(needle)) : ordered;
  }, [ordered, q]);

  const locate = async () => {
    haptic.tap();
    setProblem(null);
    if (!branches.some((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng))) {
      setProblem({ text: locationProblem("none"), settings: false });
      return;
    }
    setLocating(true);
    const found = await findMe();
    setLocating(false);
    if (!found.ok) {
      setProblem({ text: locationProblem(found.reason), settings: found.reason === "blocked" });
      haptic.warn();
      return;
    }
    const best = nearestBranch(branches, found.place);
    setPlace(found.place);
    setQ("");
    if (best) {
      haptic.success();
      onChange(best.slug);
      AccessibilityInfo.announceForAccessibility(
        t("The nearest branch is {branch}, {distance}.", { branch: shortName(best.name), distance: distanceWords(best.km).toLowerCase() }),
      );
    }
  };

  return (
    <View style={styles.wrap}>
      {findNearest ? (
        <View style={styles.nearest}>
          <Button
            kind="secondary"
            label={locating ? t("Finding you…") : t("Find the nearest branch to me")}
            busy={locating}
            icon={<NavigationArrow size={18} color={c.ink} weight="fill" />}
            onPress={locate}
          />
          {problem ? (
            <Animated.View entering={FadeIn.duration(200)} style={styles.problem} accessibilityLiveRegion="polite">
              <T v="footnote" color="ink2" center>{problem.text}</T>
              {problem.settings ? <Button kind="quiet" small label={t("Open settings")} onPress={openSettings} /> : null}
            </Animated.View>
          ) : null}
          {nearest ? (
            <Animated.View entering={FadeIn.duration(240)} style={[card, styles.found]} accessibilityLiveRegion="polite">
              <NavigationArrow size={18} color={c.tint} weight="fill" />
              <View style={styles.rowText}>
                <T v="label" color="tint">{t("Nearest to you")}</T>
                <T v="headline">{shortName(nearest.name)}</T>
                <T v="footnote" color="ink2">{distanceWords(nearest.km)}</T>
              </View>
            </Animated.View>
          ) : null}
          <View style={styles.or}>
            <View style={[styles.rule, { backgroundColor: c.hairline }]} />
            <T v="footnote" color="ink3">{place ? t("Or choose another") : t("Or find yours in the list")}</T>
            <View style={[styles.rule, { backgroundColor: c.hairline }]} />
          </View>
        </View>
      ) : null}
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
            const away = distanceWords(b.km);
            return (
              <Press
                key={b.slug}
                scaleTo={0.985}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={away ? `${b.name}, ${away}` : b.name}
                onPress={() => {
                  haptic.select();
                  onChange(b.slug);
                }}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
              >
                <View style={styles.rowText}>
                  <T v="headline">{shortName(b.name)}</T>
                  <T v="footnote" color="ink2">{away ? `${b.name} · ${away}` : b.name}</T>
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
  nearest: { gap: 12 },
  problem: { gap: 4, alignItems: "center", paddingHorizontal: 8 },
  found: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
  or: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  list: { overflow: "hidden" },
  none: { padding: 18 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 14, gap: 12 },
  rowText: { flex: 1, gap: 2 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
