// One hymnbook: find a hymn by number or by its first words.
// Virtualised with FlatList so opening English (384), Chewa (384) or Tumbuka (462)
// stays instant on Android without mounting hundreds of animated rows at once.
import { router, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import { Platform, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bundledHymns } from "../../data/hymns/index.js";
import { filterHymns, mergeHymns } from "../../lib/hymns.js";
import { hymnsResource } from "../../lib/resources.js";
import { hymnbookLabel } from "../../state/hymnbooks";
import { useT } from "../../state/language";
import type { Hymn } from "../../state/types";
import { useResource } from "../../state/useResource";
import { Empty, SavedNote } from "../../ui/Bits";
import { Field } from "../../ui/Field";
import { CaretLeft, CaretRight, MagnifyingGlass } from "../../ui/icons";
import { BAR } from "../../ui/layout";
import { Press } from "../../ui/Press";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type RowProps = {
  hymn: Hymn;
  first: boolean;
  last: boolean;
  surface: string;
  hairline: string;
  ink3: string;
  label: string;
  onOpen: (id: number) => void;
};

const HymnRow = memo(function HymnRow({
  hymn,
  first,
  last,
  surface,
  hairline,
  ink3,
  label,
  onOpen,
}: RowProps) {
  const count = (hymn.verses ?? []).length;
  return (
    <Pressable
      onPress={() => onOpen(hymn.id)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: surface, borderColor: hairline },
        first && styles.rowFirst,
        last && styles.rowLast,
        !first && { borderTopWidth: StyleSheet.hairlineWidth },
        pressed && styles.rowPressed,
      ]}
    >
      <T v="title2" color="red" style={styles.num}>{hymn.number}</T>
      <View style={styles.grow}>
        <T v="headline" numberOfLines={2}>{hymn.title}</T>
        <T v="footnote" color="ink2">
          {count} {count === 1 ? "verse" : "verses"}
          {hymn.chorus ? " · chorus" : ""}
        </T>
      </View>
      <CaretRight size={15} color={ink3} weight="bold" />
    </Pressable>
  );
});

export default function Hymnbook() {
  const { collection } = useLocalSearchParams<{ collection: string }>();
  const entry = useResource<{ collection: string; hymns: Hymn[] }>(collection ? hymnsResource(collection) : null);
  const { c } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const deferredQ = useDeferredValue(q);
  const bundled = useMemo(() => (collection ? bundledHymns(collection) : []) as Hymn[], [collection]);
  const all = useMemo(
    () => (entry.data?.hymns?.length ? (mergeHymns(bundled, entry.data.hymns) as Hymn[]) : bundled),
    [bundled, entry.data],
  );
  const rows = useMemo(() => filterHymns(all, deferredQ) as Hymn[], [all, deferredQ]);
  const label = t(hymnbookLabel(collection ?? ""));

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

  const onOpen = useCallback(
    (id: number) => {
      router.push({ pathname: "/hymn/[collection]/[id]", params: { collection: collection ?? "", id: String(id) } });
    },
    [collection],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await entry.refresh();
    } finally {
      setRefreshing(false);
    }
  }, [entry]);

  const total = rows.length;
  const renderItem = useCallback(
    ({ item, index }: { item: Hymn; index: number }) => (
      <HymnRow
        hymn={item}
        first={index === 0}
        last={index === total - 1}
        surface={c.surface}
        hairline={c.hairline}
        ink3={c.ink3}
        label={t("Hymn {number}, {title}", { number: item.number, title: item.title })}
        onOpen={onOpen}
      />
    ),
    [total, c.surface, c.hairline, c.ink3, t, onOpen],
  );

  const keyExtractor = useCallback((h: Hymn) => String(h.id), []);

  const header = (
    <View>
      <Animated.View style={[styles.head, largeTitle, { transformOrigin: "left center" }]}>
        <T v="largeTitle" accessibilityRole="header" numberOfLines={2}>{label}</T>
      </Animated.View>
      <View style={styles.pad}>
        <Field
          value={q}
          onChangeText={setQ}
          placeholder={t("Number or first words")}
          icon={<MagnifyingGlass size={18} color={c.ink3} />}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={t("Search {book}", { book: label })}
        />
      </View>
      {bundled.length ? null : <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />}
    </View>
  );

  const empty =
    entry.status === "loading" ? undefined : q.trim() ? (
      <T v="callout" color="ink2" center style={styles.noMatch}>No hymns match &ldquo;{q.trim()}&rdquo;.</T>
    ) : (
      <Empty title={t("No hymns here yet")} text={t("This hymnbook is still being typed in. Check back soon.")} />
    );

  return (
    <View style={[styles.fill, { backgroundColor: c.paper }]}>
      <Animated.FlatList
        data={rows}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        maxToRenderPerBatch={14}
        updateCellsBatchingPeriod={40}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
        contentContainerStyle={{ paddingTop: top, paddingBottom: 40 + insets.bottom }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            progressViewOffset={top}
            tintColor={c.ink2}
            colors={[c.navy]}
            progressBackgroundColor={c.surface}
          />
        }
      />

      <View style={[styles.bar, { height: top, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, material]} pointerEvents="none">
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.paper }]} />
          <View style={[styles.rule, { backgroundColor: c.hairline }]} />
        </Animated.View>
        <View style={styles.barRow} pointerEvents="box-none">
          <View style={styles.side}>
            <Press
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              accessibilityLabel={t("Back")}
              style={[styles.round, { backgroundColor: c.sunken }]}
              hitSlop={8}
            >
              <CaretLeft size={20} color={c.ink} weight="bold" />
            </Press>
          </View>
          <Animated.View style={[styles.center, smallTitle]} pointerEvents="none">
            <T v="headline" numberOfLines={1}>{label}</T>
          </Animated.View>
          <View style={[styles.side, styles.right]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  note: { marginHorizontal: 16, marginBottom: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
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
  num: { width: 44, textAlign: "center" },
  grow: { flex: 1, gap: 2 },
  noMatch: { marginTop: 24, paddingHorizontal: 32 },
  bar: { position: "absolute", left: 0, right: 0, top: 0 },
  rule: { position: "absolute", left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  barRow: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  side: { width: 88, flexDirection: "row", alignItems: "center", gap: 8 },
  right: { justifyContent: "flex-end" },
  center: { flex: 1, alignItems: "center" },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
