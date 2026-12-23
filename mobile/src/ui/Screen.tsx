// Every page: a large title in the page that hands over to a small one in the top bar as
// you scroll, pull to refresh and an optional Back button. The bar is the page's own paper
// with a hairline that appears once content passes under it.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../state/language";
import { CaretLeft } from "./icons";
import { BAR } from "./layout";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";

type Props = {
  title: string;
  eyebrow?: string;
  hero?: ReactNode; // replaces the large title (Today's greeting)
  right?: ReactNode;
  back?: boolean;
  tabbed?: boolean;
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  titleLines?: number;
  scrollRef?: ReturnType<typeof useAnimatedRef<Animated.ScrollView>>;
  onScrollY?: (y: number) => void;
  onDragChange?: (dragging: boolean, y?: number) => void;
  onViewportLayout?: (height: number) => void;
  onContentHeight?: (height: number) => void;
};

export function Screen({
  title, eyebrow, hero, right, back, tabbed, onRefresh, children, footer, contentStyle, titleLines = 2,
  scrollRef: externalScrollRef, onScrollY, onDragChange, onViewportLayout, onContentHeight,
}: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { c } = useTheme();
  const internalScrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollRef = externalScrollRef ?? internalScrollRef;
  const y = useSharedValue(0);
  const lastSentY = useSharedValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const top = insets.top + BAR;
  const hasScrollY = Boolean(onScrollY);
  const hasDragChange = Boolean(onDragChange);

  const onScroll = useAnimatedScrollHandler(
    {
      onScroll: (e) => {
        const nextY = e.contentOffset.y;
        y.value = nextY;
        if (hasScrollY && onScrollY && Math.abs(nextY - lastSentY.value) >= 8) {
          lastSentY.value = nextY;
          runOnJS(onScrollY)(nextY);
        }
      },
      onBeginDrag: () => {
        if (hasDragChange && onDragChange) runOnJS(onDragChange)(true);
      },
      onEndDrag: (e) => {
        lastSentY.value = e.contentOffset.y;
        if (hasDragChange && onDragChange) runOnJS(onDragChange)(false, e.contentOffset.y);
      },
      onMomentumEnd: (e) => {
        lastSentY.value = e.contentOffset.y;
        if (hasDragChange && onDragChange) runOnJS(onDragChange)(false, e.contentOffset.y);
      },
    },
    [hasScrollY, onScrollY, hasDragChange, onDragChange],
  );
  const material = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [8, 40], [0, 1], Extrapolation.CLAMP) }));
  const smallTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [36, 64], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [36, 64], [6, 0], Extrapolation.CLAMP) }],
  }));
  // The large title shrinks a little as it is pulled down, like a page held at its edge.
  const largeTitle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(y.value, [-120, 0], [1.08, 1], Extrapolation.CLAMP) }],
  }));

  const refresh = onRefresh
    ? async () => {
        setRefreshing(true);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
        }
      }
    : undefined;

  return (
    <View style={[styles.fill, { backgroundColor: c.paper }]}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        onLayout={onViewportLayout ? (e) => onViewportLayout(e.nativeEvent.layout.height) : undefined}
        onContentSizeChange={onContentHeight ? (_w, h) => onContentHeight(h) : undefined}
        contentContainerStyle={[
          { paddingTop: top, paddingBottom: tabbed ? 28 : 40 + insets.bottom },
          contentStyle,
        ]}
        refreshControl={
          refresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              progressViewOffset={top}
              tintColor={c.ink2}
              colors={[c.navy]}
              progressBackgroundColor={c.surface}
            />
          ) : undefined
        }
      >
        <Animated.View style={[styles.head, largeTitle, { transformOrigin: "left center" }]}>
          {hero ?? (
            <>
              {eyebrow ? <T v="label" color="ink2" style={styles.eyebrow}>{eyebrow}</T> : null}
              <T v="largeTitle" accessibilityRole="header" numberOfLines={titleLines}>{title}</T>
            </>
          )}
        </Animated.View>
        {children}
      </Animated.ScrollView>

      {footer}

      <View style={[styles.bar, { height: top, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, material]} pointerEvents="none">
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.paper }]} />
          <View style={[styles.rule, { backgroundColor: c.hairline }]} />
        </Animated.View>
        <View style={styles.barRow} pointerEvents="box-none">
          <View style={styles.side}>
            {back ? (
              <Press
                onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
                accessibilityLabel={t("Back")}
                style={[styles.round, { backgroundColor: c.sunken }]}
                hitSlop={8}
              >
                <CaretLeft size={20} color={c.ink} weight="bold" />
              </Press>
            ) : null}
          </View>
          <Animated.View style={[styles.center, smallTitle]} pointerEvents="none">
            <T v="headline" numberOfLines={1}>{title}</T>
          </Animated.View>
          <View style={[styles.side, styles.right]}>{right}</View>
        </View>
      </View>
    </View>
  );
}

export function RoundButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={[styles.round, { backgroundColor: c.sunken }]} hitSlop={8} feedback="tap">
      {children}
    </Press>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  eyebrow: { marginBottom: 8 },
  bar: { position: "absolute", left: 0, right: 0, top: 0 },
  rule: { position: "absolute", left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  barRow: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  side: { width: 88, flexDirection: "row", alignItems: "center", gap: 8 },
  right: { justifyContent: "flex-end" },
  center: { flex: 1, alignItems: "center" },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
