// Every page: a large title in the page that hands over to a small one in a frosted bar as
// you scroll, pull to refresh, room for the tab bar, and an optional Back button.
import { router } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurTarget, Material, type ViewRef } from "./Chrome";
import { CaretLeft } from "./icons";
import { BAR, TAB_GAP, TAB_HEIGHT } from "./layout";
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
  contentStyle?: StyleProp<ViewStyle>;
  titleLines?: number;
};

export function Screen({ title, eyebrow, hero, right, back, tabbed, onRefresh, children, contentStyle, titleLines = 2 }: Props) {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const target = useRef<ViewRef>(null);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const top = insets.top + BAR;

  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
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
      <BlurTarget target={target} style={styles.fill}>
        <Animated.ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            { paddingTop: top, paddingBottom: (tabbed ? TAB_HEIGHT + TAB_GAP + 28 : 40) + insets.bottom },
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
                {eyebrow ? <T v="label" color="red" style={styles.eyebrow}>{eyebrow}</T> : null}
                <T v="largeTitle" accessibilityRole="header" numberOfLines={titleLines}>{title}</T>
              </>
            )}
          </Animated.View>
          {children}
        </Animated.ScrollView>
      </BlurTarget>

      <View style={[styles.bar, { height: top, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, material]} pointerEvents="none">
          <Material />
          <View style={[styles.rule, { backgroundColor: c.hairline }]} />
        </Animated.View>
        <View style={styles.barRow} pointerEvents="box-none">
          <View style={styles.side}>
            {back ? (
              <Press
                onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
                accessibilityLabel="Back"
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
