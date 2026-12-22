// The Bible reader: one chapter at a time, in paragraphs, opening where the member left off.
// The book and chapter at the top open the list of books; the three Bibles (GNT, KJV, Chichewa)
// switch underneath. Tapping verses marks them, and the floating bar shares them.
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { shareWords, stepChapter } from "../lib/bible.js";
import { languageInfo } from "../lib/i18n/index.js";
import { haptic } from "../platform/haptics";
import { shareText } from "../platform/share";
import { useBible, useBibleChapter, type Bible, type BibleItem, type Place } from "../state/bible";
import { useLanguage } from "../state/language";
import { Empty } from "../ui/Bits";
import { Button } from "../ui/Button";
import { useCardStyle } from "../ui/Card";
import { CaretDown, CaretLeft, CaretRight, ShareNetwork, X } from "../ui/icons";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { Segmented } from "../ui/Segmented";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

const bookName = (bible: Bible, id: string) => bible.books.find((b) => b.id === id)?.name ?? id;

export default function BibleReadScreen() {
  const { bibles, bible, place, go, chooseBible } = useBible();
  const { t } = useLanguage();

  if (!bible || !place) {
    return (
      <Screen title={t("Bible")} back>
        <Empty
          title={t("The Bible is on its way")}
          text={t("The church is adding the Bible in English, Chichewa and Chitumbuka. It will be here when it is ready, and you will be able to read it without the internet.")}
        />
      </Screen>
    );
  }
  return <Reader key={`${bible.code}.${place.book}.${place.chapter}`} bibles={bibles} bible={bible} place={place} go={go} chooseBible={chooseBible} />;
}

function Reader({ bibles, bible, place, go, chooseBible }: {
  bibles: Bible[];
  bible: Bible;
  place: Place;
  go: (p: Place) => void;
  chooseBible: (code: string) => void;
}) {
  const { c, reduceMotion } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { items, status, retry } = useBibleChapter(bible, place);
  const [chosen, setChosen] = useState<string[]>([]);
  const name = bookName(bible, place.book);
  const title = `${name} ${place.chapter}`;
  const prev = stepChapter(bible, place, -1) as Place | null;
  const next = stepChapter(bible, place, 1) as Place | null;

  const toggle = (v: string) => {
    haptic.select();
    setChosen((list) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]));
  };
  const share = async () => {
    const words = shareWords(bible, name, place.chapter, items, chosen);
    const result = await shareText({ title: words.ref, text: words.text });
    if (result !== "cancelled" && result !== "failed") setChosen([]);
  };
  const shared = chosen.length ? shareWords(bible, name, place.chapter, items, chosen).ref : "";

  return (
    <View style={styles.fill}>
      <Screen
        title={title}
        back
        contentStyle={chosen.length ? styles.roomForBar : undefined}
        hero={
          <View>
            <T v="label" color="ink2" style={styles.eyebrow}>{bible.name}</T>
            <Press
              onPress={() => router.push("/bible-books")}
              accessibilityRole="button"
              accessibilityLabel={t("{place}. Choose a book and chapter", { place: title })}
              scaleTo={0.98}
              style={styles.titleRow}
            >
              <T v="largeTitle" accessibilityRole="header" numberOfLines={2} style={styles.shrink}>{title}</T>
              <View style={[styles.caret, { backgroundColor: c.sunken }]}>
                <CaretDown size={16} color={c.ink} weight="bold" />
              </View>
            </Press>
            {bibles.length > 1 && bibles.length <= 4 ? (
              <View style={styles.switch}>
                <Segmented
                  options={bibles.map((b) => ({ key: b.code, label: b.tabLabel || b.short || languageInfo(b.language).native }))}
                  value={bible.code}
                  onChange={chooseBible}
                />
              </View>
            ) : null}
          </View>
        }
      >
        <View style={styles.text}>
          {status === "loading" ? (
            <ChapterSkeleton />
          ) : status === "offline" ? (
            <Empty
              title={t("This chapter isn't saved on this phone yet")}
              text={t("Connect to the internet to read it. Chapters you open stay saved for offline reading.")}
              action={t("Try again")}
              onAction={retry}
            />
          ) : items.length ? (
            blocks(items).map((block, k) =>
              block.kind === "heading" ? (
                <T key={k} v="headline" accessibilityRole="header" style={styles.heading}>{block.text}</T>
              ) : (
                <T key={k} v="read" style={styles.paragraph}>
                  {block.verses.map((it) => {
                    const on = chosen.includes(it.v!);
                    return (
                      <T
                        key={it.v}
                        v="read"
                        onPress={() => toggle(it.v!)}
                        style={on ? { backgroundColor: c.sunken } : undefined}
                        accessibilityLabel={t("Verse {n}", { n: it.v! })}
                      >
                        <T v="caption" color="ink3" style={styles.number}>{`${it.v}\u00A0`}</T>
                        {`${it.t} `}
                      </T>
                    );
                  })}
                </T>
              ),
            )
          ) : (
            <Empty title={t("This chapter isn't in this Bible")} text={t("Choose another book or chapter.")} />
          )}
        </View>

        <View style={styles.steps}>
          {prev ? (
            <Step label={t("Previous")} place={`${bookName(bible, prev.book)} ${prev.chapter}`} onPress={() => go(prev)} back />
          ) : <View style={styles.stepGap} />}
          {next ? (
            <Step label={t("Next")} place={`${bookName(bible, next.book)} ${next.chapter}`} onPress={() => go(next)} />
          ) : <View style={styles.stepGap} />}
        </View>

        {bible.attribution ? (
          <T v="caption" color="ink3" center style={styles.attribution}>{bible.attribution}</T>
        ) : null}
      </Screen>

      {chosen.length ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(180)}
          exiting={reduceMotion ? undefined : FadeOutDown.duration(140)}
          style={[
            styles.bar,
            {
              backgroundColor: c.surface,
              borderColor: c.hairline,
              shadowColor: c.shadow,
              bottom: Math.max(12, insets.bottom + 8),
            },
          ]}
        >
          <T v="subhead" numberOfLines={1} style={styles.barRef}>{shared}</T>
          <View style={styles.barActions}>
            <Button label={t("Share")} small icon={<ShareNetwork size={18} color={c.onPrimary} weight="bold" />} onPress={share} />
            <Press onPress={() => setChosen([])} accessibilityLabel={t("Clear the marked verses")} hitSlop={8} style={[styles.clear, { backgroundColor: c.sunken }]}>
              <X size={16} color={c.ink} weight="bold" />
            </Press>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const SKELETON_WIDTHS = ["58%", "100%", "96%", "92%", "78%", "100%", "94%", "86%"] as const;

function ChapterSkeleton() {
  const { c } = useTheme();
  return (
    <View style={styles.skeleton} accessibilityLabel="Loading">
      {SKELETON_WIDTHS.map((w, idx) => (
        <View
          key={idx}
          style={[
            styles.skeletonLine,
            idx === 0 ? styles.skeletonHead : null,
            idx === 5 ? styles.skeletonGap : null,
            { width: w, backgroundColor: c.sunken },
          ]}
        />
      ))}
    </View>
  );
}

function Step({ label, place, onPress, back }: { label: string; place: string; onPress: () => void; back?: boolean }) {
  const { c } = useTheme();
  const card = useCardStyle();
  const Icon = back ? CaretLeft : CaretRight;
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${place}`} scaleTo={0.97} style={[card, styles.step, back ? null : styles.stepNext]}>
      {back ? <Icon size={18} color={c.ink2} weight="bold" /> : null}
      <View style={[styles.shrink, back ? null : styles.alignEnd]}>
        <T v="caption" color="ink2">{label}</T>
        <T v="headline" numberOfLines={1}>{place}</T>
      </View>
      {back ? null : <Icon size={18} color={c.ink2} weight="bold" />}
    </Press>
  );
}

type Block = { kind: "heading"; text: string } | { kind: "paragraph"; verses: BibleItem[] };

// Headings stand alone; verses run together until one starts a new paragraph.
function blocks(items: BibleItem[]): Block[] {
  const out: Block[] = [];
  for (const it of items) {
    if (it.h) {
      out.push({ kind: "heading", text: it.h });
      continue;
    }
    if (it.v == null) continue;
    const last = out[out.length - 1];
    if (!last || last.kind !== "paragraph" || it.p) out.push({ kind: "paragraph", verses: [it] });
    else last.verses.push(it);
  }
  return out;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  eyebrow: { marginBottom: 6 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start" },
  shrink: { flexShrink: 1 },
  caret: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginTop: 4 },
  switch: { marginTop: 16 },
  text: { paddingHorizontal: 20 },
  heading: { marginTop: 18, marginBottom: 6 },
  paragraph: { marginBottom: 12 },
  number: { fontVariant: ["tabular-nums"] },
  skeleton: { paddingTop: 12, gap: 12 },
  skeletonLine: { height: 15, borderRadius: 8 },
  skeletonHead: { height: 18, marginBottom: 6 },
  skeletonGap: { marginTop: 10 },
  steps: { flexDirection: "row", gap: 12, paddingHorizontal: 20, marginTop: 20 },
  step: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  stepNext: { justifyContent: "flex-end" },
  stepGap: { flex: 1 },
  alignEnd: { alignItems: "flex-end" },
  attribution: { marginTop: 16, paddingHorizontal: 20 },
  roomForBar: { paddingBottom: 96 },
  bar: {
    position: "absolute", left: 16, right: 16, bottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12,
    paddingLeft: 18, paddingRight: 12, paddingVertical: 10, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  barRef: { flex: 1, minWidth: 0 },
  barActions: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 0 },
  clear: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
