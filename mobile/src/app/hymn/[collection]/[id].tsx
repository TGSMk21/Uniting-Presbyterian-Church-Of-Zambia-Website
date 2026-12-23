// A hymn to sing from: large numbered verses, the chorus once after the first verse as
// hymnbooks print it, a text size that is remembered, smooth adjustable auto-scroll with
// active-stanza focus while singing, and the screen kept awake.
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedRef } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bundledHymns } from "../../../data/hymns/index.js";
import { hymnFavItem, isFaved } from "../../../lib/favourites.js";
import { findHymn } from "../../../lib/hymns.js";
import {
  DEFAULT_PACE,
  PACE_KEY,
  SCROLL_PACES,
  activeStanzaIndex,
  clampPace,
  nextScrollOffset,
  pixelsPerSecond,
  stanzaScrollTarget,
} from "../../../lib/hymnScroll.js";
import { hymnsResource } from "../../../lib/resources.js";
import { readJSON, writeJSON } from "../../../lib/storage.js";
import { prefs } from "../../../platform/prefs";
import { shareText } from "../../../platform/share";
import { useApp } from "../../../state/app";
import { hymnbookLabel } from "../../../state/hymnbooks";
import { useT } from "../../../state/language";
import type { Hymn } from "../../../state/types";
import { useResource } from "../../../state/useResource";
import { Empty, HeartButton, Rise } from "../../../ui/Bits";
import { Minus, Pause, Play, Plus, ShareNetwork } from "../../../ui/icons";
import { Press } from "../../../ui/Press";
import { Screen } from "../../../ui/Screen";
import { T } from "../../../ui/Text";
import { useTheme } from "../../../ui/theme";
import { fonts } from "../../../ui/tokens";

const SCALES = [0.9, 1, 1.15, 1.3];
const SIZE_KEY = "upcz.textSize";

type StanzaItem =
  | { kind: "verse"; verseNumber: number; text: string }
  | { kind: "chorus"; text: string };

export default function HymnPage() {
  const { collection, id } = useLocalSearchParams<{ collection: string; id: string }>();
  return <HymnReader key={`${collection ?? ""}/${id ?? ""}`} collection={collection} id={id} />;
}

function HymnReader({ collection, id }: { collection?: string; id?: string }) {
  useEffect(() => {
    if (Platform.OS === "web") return;
    void activateKeepAwakeAsync("upcz-hymn").catch(() => {});
    return () => {
      void deactivateKeepAwake("upcz-hymn").catch(() => {});
    };
  }, []);
  const insets = useSafeAreaInsets();
  const entry = useResource<{ collection: string; hymns: Hymn[] }>(collection ? hymnsResource(collection) : null);
  const { favs, toggleFav } = useApp();
  const { c } = useTheme();
  const t = useT();
  const [size, setSize] = useState(1);
  const [paceIndex, setPaceIndex] = useState(DEFAULT_PACE);
  const [playing, setPlaying] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const draggingRef = useRef(false);
  const playingRef = useRef(false);
  const bodyTopRef = useRef(0);
  const stanzaBoxesRef = useRef<({ relY: number; height: number } | undefined)[]>([]);
  const paceRef = useRef(paceIndex);
  const scaleRef = useRef(SCALES[size]);

  const hymn = useMemo<Hymn | null>(() => {
    const bundled = (collection ? bundledHymns(collection) : []) as Hymn[];
    const local = findHymn(bundled, id) as Hymn | null;
    const remoteList = entry.data?.hymns;
    if (remoteList?.length) {
      if (local) {
        const updated = remoteList.find((h) => h.number === local.number);
        if (updated) return { ...local, ...updated, id: local.id };
      } else {
        const remote = findHymn(remoteList, id) as Hymn | null;
        if (remote) return remote;
      }
    }
    if (local) return local;
    const fav = (favs.hymns as { id: number; snapshot?: Hymn }[]).find((f) => String(f.id) === String(id))?.snapshot;
    return fav ?? null;
  }, [collection, id, entry.data, favs.hymns]);
  const label = t(hymnbookLabel(collection ?? ""));

  const stanzas = useMemo<StanzaItem[]>(() => {
    if (!hymn) return [];
    const items: StanzaItem[] = [];
    const verses = hymn.verses ?? [];
    verses.forEach((text, i) => {
      items.push({ kind: "verse", verseNumber: i + 1, text });
      if (i === 0 && hymn.chorus) {
        items.push({ kind: "chorus", text: hymn.chorus });
      }
    });
    if (!verses.length && hymn.chorus) {
      items.push({ kind: "chorus", text: hymn.chorus });
    }
    return items;
  }, [hymn]);

  useEffect(() => {
    paceRef.current = paceIndex;
  }, [paceIndex]);

  useEffect(() => {
    scaleRef.current = SCALES[size];
  }, [size]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    void readJSON(prefs, SIZE_KEY, 1).then((v: unknown) => {
      if (Number.isInteger(v)) setSize(Math.max(0, Math.min(SCALES.length - 1, v as number)));
    });
    void readJSON(prefs, PACE_KEY, DEFAULT_PACE).then((v: unknown) => {
      if (Number.isInteger(v)) setPaceIndex(clampPace(v as number));
    });
  }, []);

  const change = (by: number) =>
    setSize((now) => {
      const next = Math.max(0, Math.min(SCALES.length - 1, now + by));
      void writeJSON(prefs, SIZE_KEY, next);
      return next;
    });

  const changePace = (by: number) =>
    setPaceIndex((now) => {
      const next = clampPace(now + by);
      void writeJSON(prefs, PACE_KEY, next);
      return next;
    });

  const updateActiveForScroll = useCallback((y: number) => {
    const base = bodyTopRef.current;
    const boxes = stanzaBoxesRef.current.map((b) => (b ? { y: base + b.relY, height: b.height } : undefined));
    if (!boxes.length) return;
    const focalY = y + Math.max(120, viewportHeightRef.current * 0.34);
    const next = activeStanzaIndex(boxes, focalY);
    if (next >= 0) {
      setActiveIdx((prev) => (prev === next ? prev : next));
    }
  }, []);

  const onScrollY = useCallback((y: number) => {
    scrollYRef.current = y;
    if (playingRef.current) updateActiveForScroll(y);
  }, [updateActiveForScroll]);

  const onDragChange = useCallback((dragging: boolean, y?: number) => {
    draggingRef.current = dragging;
    if (typeof y === "number") {
      scrollYRef.current = y;
      if (playingRef.current) updateActiveForScroll(y);
    }
  }, [updateActiveForScroll]);

  const onViewportLayout = useCallback((height: number) => {
    viewportHeightRef.current = height;
  }, []);

  const onContentHeight = useCallback((height: number) => {
    contentHeightRef.current = height;
  }, []);

  // Smooth 60fps auto-scroll loop while singing.
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTime = 0;

    const tick = (now: number) => {
      if (!lastTime) lastTime = now;
      const dtMs = now - lastTime;
      lastTime = now;

      if (!draggingRef.current) {
        const maxY = Math.max(0, contentHeightRef.current - viewportHeightRef.current);
        const speed = pixelsPerSecond(paceRef.current, scaleRef.current);
        const step = nextScrollOffset({
          y: scrollYRef.current,
          maxY,
          dtMs,
          pxPerSec: speed,
        });
        scrollYRef.current = step.y;
        scrollRef.current?.scrollTo({ y: step.y, animated: false });
        updateActiveForScroll(step.y);
        if (step.reachedEnd) {
          setPlaying(false);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, scrollRef, updateActiveForScroll]);

  const togglePlay = () => {
    const maxY = Math.max(0, contentHeightRef.current - viewportHeightRef.current);
    if (!playing && maxY > 0 && scrollYRef.current >= maxY - 4) {
      scrollYRef.current = 0;
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      setActiveIdx(0);
    }
    setPlaying((p) => !p);
  };

  const jumpToStanza = (idx: number) => {
    const raw = stanzaBoxesRef.current[idx];
    if (!raw) return;
    const box = { y: bodyTopRef.current + raw.relY, height: raw.height };
    const maxY = Math.max(0, contentHeightRef.current - viewportHeightRef.current);
    const targetY = stanzaScrollTarget(box, viewportHeightRef.current, maxY);
    scrollYRef.current = targetY;
    setActiveIdx(idx);
    scrollRef.current?.scrollTo({ y: targetY, animated: true });
  };

  if (!hymn) {
    return (
      <Screen title={label} back>
        {entry.status === "loading" ? null : <Empty title={t("This hymn isn't on this phone")} text={t("Connect to the internet and open the hymnbook again.")} />}
      </Screen>
    );
  }

  const scale = SCALES[size];
  const verseStyle = { fontFamily: fonts.read, fontSize: 20 * scale, lineHeight: 31 * scale };
  const pace = SCROLL_PACES[paceIndex];

  const scrollDock = (
    <View
      style={[styles.dockWrap, { paddingBottom: Math.max(12, insets.bottom + 8) }]}
      pointerEvents="box-none"
    >
      <View style={[styles.dock, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        <Press
          onPress={togglePlay}
          accessibilityLabel={playing ? t("Pause auto-scroll") : t("Start auto-scroll")}
          style={[styles.playBtn, { backgroundColor: playing ? c.red : c.navy }]}
          feedback="tap"
          hitSlop={4}
        >
          {playing ? (
            <Pause size={18} color="#FFFFFF" weight="fill" />
          ) : (
            <Play size={18} color="#FFFFFF" weight="fill" />
          )}
        </Press>

        <View style={[styles.dockDivider, { backgroundColor: c.hairline }]} />

        <Press
          onPress={() => changePace(-1)}
          disabled={paceIndex === 0}
          accessibilityLabel={t("Slower")}
          style={styles.paceBtn}
          hitSlop={4}
        >
          <Minus size={16} color={paceIndex === 0 ? c.ink3 : c.ink} weight="bold" />
        </Press>

        <View style={styles.paceReadout} accessible={false}>
          <T v="subhead" color={playing ? "ink" : "ink2"} style={styles.paceText}>{pace.label}</T>
        </View>

        <Press
          onPress={() => changePace(1)}
          disabled={paceIndex === SCROLL_PACES.length - 1}
          accessibilityLabel={t("Faster")}
          style={styles.paceBtn}
          hitSlop={4}
        >
          <Plus size={16} color={paceIndex === SCROLL_PACES.length - 1 ? c.ink3 : c.ink} weight="bold" />
        </Press>
      </View>
    </View>
  );

  return (
    <Screen
      title={hymn.title}
      eyebrow={`${label} · ${hymn.number}`}
      back
      titleLines={3}
      scrollRef={scrollRef}
      onScrollY={onScrollY}
      onDragChange={onDragChange}
      onViewportLayout={onViewportLayout}
      onContentHeight={onContentHeight}
      contentStyle={{ paddingBottom: 120 + insets.bottom }}
      footer={scrollDock}
      right={
        <HeartButton
          on={isFaved(favs, "hymns", hymn.id)}
          onToggle={() => toggleFav("hymns", hymnFavItem(hymn, label))}
          label={t("Keep this hymn in favourites")}
        />
      }
    >
      <View style={styles.tools}>
        <View style={[styles.sizer, { backgroundColor: c.sunken }]}>
          <Press onPress={() => change(-1)} disabled={size === 0} accessibilityLabel={t("Smaller text")} style={styles.sizeBtn} hitSlop={4}>
            <T v="subhead" color={size === 0 ? "ink3" : "ink"}>A</T>
          </Press>
          <View style={[styles.sizeRule, { backgroundColor: c.hairline }]} />
          <Press
            onPress={() => change(1)}
            disabled={size === SCALES.length - 1}
            accessibilityLabel={t("Larger text")}
            style={styles.sizeBtn}
            hitSlop={4}
          >
            <T v="title2" color={size === SCALES.length - 1 ? "ink3" : "ink"} style={styles.bigA}>A</T>
          </Press>
        </View>
        <Press
          onPress={() =>
            void shareText({
              title: `${hymn.number}. ${hymn.title}`,
              text: [`${hymn.number}. ${hymn.title}`, ...(hymn.verses ?? []).map((v, i) => `${i + 1}. ${v}`), hymn.chorus ? `${t("Chorus")}: ${hymn.chorus}` : ""]
                .filter(Boolean)
                .join("\n\n"),
            })
          }
          accessibilityLabel={t("Share this hymn")}
          style={[styles.share, { backgroundColor: c.sunken }]}
        >
          <ShareNetwork size={18} color={c.ink} />
        </Press>
      </View>

      {hymn.notes ? <T v="footnote" color="ink2" style={styles.notes}>{hymn.notes}</T> : null}

      <View
        onLayout={(e) => {
          bodyTopRef.current = e.nativeEvent.layout.y;
        }}
      >
        <Rise i={0} style={styles.body}>
          {stanzas.map((item, idx) => {
            const dimmed = playing && idx !== activeIdx;
            return (
              <Pressable
                key={`${item.kind}-${idx}`}
                onPress={playing ? () => jumpToStanza(idx) : undefined}
                onLayout={(e) => {
                  stanzaBoxesRef.current[idx] = {
                    relY: e.nativeEvent.layout.y,
                    height: e.nativeEvent.layout.height,
                  };
                }}
                style={{ opacity: dimmed ? 0.36 : 1 }}
              >
                {item.kind === "verse" ? (
                  <View style={styles.verse}>
                    <T style={[styles.verseNum, { color: c.red, fontSize: 22 * scale, lineHeight: 31 * scale }]} accessible={false}>
                      {item.verseNumber}
                    </T>
                    <T selectable style={[verseStyle, styles.verseText, { color: c.ink }]}>{item.text}</T>
                  </View>
                ) : (
                  <View style={[styles.chorus, { borderLeftColor: c.red }]}>
                    <T v="label" color="red" style={styles.chorusLabel}>{t("Chorus")}</T>
                    <T selectable style={[verseStyle, { fontFamily: fonts.readItalic, color: c.ink }]}>{item.text}</T>
                  </View>
                )}
              </Pressable>
            );
          })}
          <View style={styles.end}>
            <View style={[styles.endRule, { backgroundColor: c.hairline }]} />
          </View>
        </Rise>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, marginBottom: 18 },
  sizer: { flexDirection: "row", alignItems: "center", borderRadius: 999, height: 38, paddingHorizontal: 4 },
  sizeBtn: { width: 44, height: 38, alignItems: "center", justifyContent: "center" },
  sizeRule: { width: 1, height: 18 },
  bigA: { fontSize: 22, lineHeight: 26 },
  share: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  notes: { paddingHorizontal: 22, marginBottom: 18 },
  body: { paddingHorizontal: 22 },
  verse: { flexDirection: "row", gap: 14, marginBottom: 22 },
  verseNum: { width: 22, fontVariant: ["lining-nums"], fontFamily: fonts.display, textAlign: "right" },
  verseText: { flex: 1 },
  chorus: { borderLeftWidth: 2, marginLeft: 36, paddingLeft: 16, marginBottom: 24, gap: 6 },
  chorusLabel: { marginBottom: 2 },
  end: { alignItems: "center", marginTop: 8 },
  endRule: { width: 40, height: 1 },
  dockWrap: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" },
  dock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: "0px 4px 16px rgba(10,14,40,0.14)",
  },
  playBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  dockDivider: { width: 1, height: 22, marginHorizontal: 4 },
  paceBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  paceReadout: { minWidth: 46, alignItems: "center", justifyContent: "center" },
  paceText: { fontVariant: ["tabular-nums"] },
});
