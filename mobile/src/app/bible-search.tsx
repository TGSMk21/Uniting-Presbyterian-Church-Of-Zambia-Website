// Offline phrase, reference and semantic Bible search over the bundled Good News Bible.
// Builds its search index in small chunks so Android never drops frames while typing,
// and opens the chosen verse directly in the Bible reader.
import { router } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { searchBibleAsync, SUGGESTED_SEARCHES } from "../lib/bibleSearch.js";
import { haptic } from "../platform/haptics";
import { useBible } from "../state/bible";
import { useLanguage } from "../state/language";
import { Empty } from "../ui/Bits";
import { Field } from "../ui/Field";
import { CaretLeft, CaretRight, MagnifyingGlass, X } from "../ui/icons";
import { BAR } from "../ui/layout";
import { Press } from "../ui/Press";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

type SearchHit = {
  id: string;
  book: string;
  bookName: string;
  chapter: number;
  verse: string;
  text: string;
  score: number;
  kind: "reference" | "exact" | "phrase" | "semantic";
};

type RowProps = {
  item: SearchHit;
  first: boolean;
  last: boolean;
  surface: string;
  hairline: string;
  sunken: string;
  ink3: string;
  badge: string;
  onOpen: (item: SearchHit) => void;
};

const ResultRow = memo(function ResultRow({
  item,
  first,
  last,
  surface,
  hairline,
  sunken,
  ink3,
  badge,
  onOpen,
}: RowProps) {
  const refLabel = `${item.bookName} ${item.chapter}:${item.verse}`;
  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${refLabel}. ${item.text}`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: surface, borderColor: hairline },
        first && styles.rowFirst,
        last && styles.rowLast,
        !first && { borderTopWidth: StyleSheet.hairlineWidth },
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.rowBody}>
        <View style={styles.rowHead}>
          <T v="subhead" color="red" style={styles.ref}>{refLabel}</T>
          {badge ? (
            <View style={[styles.badge, { backgroundColor: sunken }]}>
              <T v="caption" color="ink2">{badge}</T>
            </View>
          ) : null}
        </View>
        <T v="readSmall" color="ink" numberOfLines={3}>{item.text}</T>
      </View>
      <CaretRight size={15} color={ink3} weight="bold" />
    </Pressable>
  );
});

export default function BibleSearchScreen() {
  const { bibles, bible, go } = useBible();
  const { t } = useLanguage();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const runIdRef = useRef(0);

  // Search runs offline against the bundled Good News Bible and opens the chapter in the member's active Bible.
  const searchableBible = useMemo(() => bibles.find((b) => b.load) ?? bible, [bibles, bible]);
  const title = t("Search the Bible");

  useEffect(() => {
    const trimmed = query.trim();
    const runId = ++runIdRef.current;
    if (trimmed.length < 2 || !searchableBible) {
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      void searchBibleAsync({
        bible: searchableBible,
        query: trimmed,
        limit: 40,
        chunkSize: 6,
        isCancelled: () => runIdRef.current !== runId,
      }).then((found) => {
        if (runIdRef.current !== runId) return;
        setResults((found ?? []) as SearchHit[]);
        setSearching(false);
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [query, searchableBible]);

  const y = useSharedValue(0);
  const top = insets.top + BAR;
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.value = e.contentOffset.y;
    },
  });
  const material = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [8, 40], [0, 1], Extrapolation.CLAMP),
  }));
  const smallTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [36, 64], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [36, 64], [6, 0], Extrapolation.CLAMP) }],
  }));
  const largeTitle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(y.value, [-120, 0], [1.08, 1], Extrapolation.CLAMP) }],
  }));

  const openHit = useCallback(
    (item: SearchHit) => {
      haptic.select();
      go({ book: item.book, chapter: item.chapter });
      router.replace({ pathname: "/bible-read", params: { verse: item.verse } });
    },
    [go],
  );

  const trimmed = query.trim();
  const visibleResults = trimmed.length < 2 ? [] : results;
  const isSearching = trimmed.length >= 2 && searching;
  const total = visibleResults.length;

  const badgeFor = useCallback(
    (kind: SearchHit["kind"]) => {
      if (kind === "reference") return t("Reference");
      if (kind === "exact") return t("Exact match");
      if (kind === "semantic") return t("Related verse");
      return "";
    },
    [t],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: SearchHit; index: number }) => (
      <ResultRow
        item={item}
        first={index === 0}
        last={index === total - 1}
        surface={c.surface}
        hairline={c.hairline}
        sunken={c.sunken}
        ink3={c.ink3}
        badge={badgeFor(item.kind)}
        onOpen={openHit}
      />
    ),
    [total, c.surface, c.hairline, c.sunken, c.ink3, badgeFor, openHit],
  );

  const keyExtractor = useCallback((item: SearchHit) => item.id, []);

  const header = (
    <View>
      <Animated.View style={[styles.head, largeTitle, { transformOrigin: "left center" }]}>
        <T v="largeTitle" accessibilityRole="header" numberOfLines={2}>{title}</T>
      </Animated.View>
      <View style={styles.searchWrap}>
        <Field
          value={query}
          onChangeText={setQuery}
          placeholder={t("Phrase, verse or topic")}
          accessibilityLabel={t("Search the Bible")}
          icon={<MagnifyingGlass size={18} color={c.ink3} />}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          right={
            query.length ? (
              <Pressable
                onPress={() => {
                  setQuery("");
                  setResults([]);
                  setSearching(false);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t("Close")}
                style={styles.clearBtn}
              >
                <X size={16} color={c.ink2} weight="bold" />
              </Pressable>
            ) : null
          }
        />
        {bible && bible.code !== searchableBible?.code ? (
          <T v="caption" color="ink3" style={styles.note}>
            {t("Searches the Good News Bible offline and opens the chapter in your chosen Bible.")}
          </T>
        ) : null}
      </View>
    </View>
  );

  const empty =
    trimmed.length < 2 ? (
      <View style={styles.emptyWrap}>
        <T v="callout" color="ink2" style={styles.helper}>
          {t("Search by exact phrase, reference like John 3:16, or topic like peace, forgiveness or anxiety.")}
        </T>
        <T v="label" color="ink2" style={styles.suggestLabel}>{t("Try searching for")}</T>
        <View style={styles.chips}>
          {SUGGESTED_SEARCHES.map((sample) => (
            <Pressable
              key={sample}
              onPress={() => {
                haptic.select();
                setQuery(sample);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: c.surface, borderColor: c.hairline },
                pressed && styles.rowPressed,
              ]}
            >
              <T v="subhead" color="ink">{sample}</T>
            </Pressable>
          ))}
        </View>
      </View>
    ) : isSearching ? (
      <T v="callout" color="ink2" center style={styles.statusText}>{t("Searching")}</T>
    ) : (
      <Empty
        title={t("No verses matched \"{search}\". Try another word, phrase or topic.", { search: trimmed })}
      />
    );

  return (
    <View style={[styles.fill, { backgroundColor: c.paper }]}>
      <Animated.FlatList
        data={visibleResults}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
        contentContainerStyle={{ paddingTop: top, paddingBottom: 40 + insets.bottom }}
      />

      <View style={[styles.bar, { height: top, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, material]} pointerEvents="none">
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.paper }]} />
          <View style={[styles.rule, { backgroundColor: c.hairline }]} />
        </Animated.View>
        <View style={styles.barRow} pointerEvents="box-none">
          <View style={styles.side}>
            <Press
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/bible"))}
              accessibilityLabel={t("Back")}
              style={[styles.round, { backgroundColor: c.sunken }]}
              hitSlop={8}
            >
              <CaretLeft size={20} color={c.ink} weight="bold" />
            </Press>
          </View>
          <Animated.View style={[styles.center, smallTitle]} pointerEvents="none">
            <T v="headline" numberOfLines={1}>{title}</T>
          </Animated.View>
          <View style={[styles.side, styles.right]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 },
  searchWrap: { paddingHorizontal: 16, marginBottom: 16, gap: 8 },
  note: { paddingHorizontal: 4 },
  clearBtn: { padding: 4 },
  emptyWrap: { paddingHorizontal: 20, paddingTop: 4, gap: 14 },
  helper: { lineHeight: 22 },
  suggestLabel: { marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusText: { marginTop: 28 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginHorizontal: 16,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  rowFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  rowLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  rowPressed: { opacity: 0.65 },
  rowBody: { flex: 1, gap: 6 },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  ref: { flexShrink: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  bar: { position: "absolute", left: 0, right: 0, top: 0 },
  rule: { position: "absolute", left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  barRow: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  side: { width: 88, flexDirection: "row", alignItems: "center", gap: 8 },
  right: { justifyContent: "flex-end" },
  center: { flex: 1, alignItems: "center" },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
