// Persistent in-app video player and draggable Picture-in-Picture overlay.
// Mounted once at the app root so live streams and sermons keep playing without reloading
// when the member switches to the Bible, hymnbooks or any other screen.
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useMemo, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PIP_ASPECT, PIP_BAR_HEIGHT, pipBounds, pipCornerPosition, pipDimensions } from "../lib/pip.js";
import { haptic } from "../platform/haptics";
import { openVideo } from "../platform/links";
import { VideoEmbed } from "../platform/videoEmbed";
import { useT } from "../state/language";
import { type ActiveVideo, type PipCorner, useVideoPlayer } from "../state/player";
import { Button } from "./Button";
import { useCardStyle } from "./Card";
import { ArrowsOutSimple, ArrowUpRight, BookOpenText, DotsSixVertical, MusicNotesSimple, PictureInPicture, X } from "./icons";
import { BAR } from "./layout";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";
import { springs } from "./tokens";

function KeepScreenAwake() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    void activateKeepAwakeAsync("upcz-video").catch(() => {});
    return () => {
      void deactivateKeepAwake("upcz-video").catch(() => {});
    };
  }, []);
  return null;
}

export function VideoOverlay() {
  const {
    video,
    mode,
    corner,
    minimizePlayer,
    expandPlayer,
    setCorner,
    closePlayer,
    minimizeAndOpenBible,
    minimizeAndOpenHymns,
  } = useVideoPlayer();

  if (!video || mode === "closed") return null;

  return (
    <>
      <KeepScreenAwake />
      <ActivePlayerOverlay
        video={video}
        expanded={mode === "expanded"}
        corner={corner}
        onMinimize={minimizePlayer}
        onExpand={expandPlayer}
        onCorner={setCorner}
        onClose={closePlayer}
        onOpenBible={minimizeAndOpenBible}
        onOpenHymns={minimizeAndOpenHymns}
      />
    </>
  );
}

type OverlayProps = {
  video: ActiveVideo;
  expanded: boolean;
  corner: PipCorner;
  onMinimize: () => void;
  onExpand: () => void;
  onCorner: (corner: PipCorner) => void;
  onClose: () => void;
  onOpenBible: () => void;
  onOpenHymns: () => void;
};

function ActivePlayerOverlay({
  video,
  expanded,
  corner,
  onMinimize,
  onExpand,
  onCorner,
  onClose,
  onOpenBible,
  onOpenHymns,
}: OverlayProps) {
  const { width: vw, height: vh } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { c, reduceMotion } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);
  const failed = failedVideoId === video.videoId;

  // Android Back while expanded shrinks the player into Picture-in-Picture instead of closing it.
  useEffect(() => {
    if (!expanded || Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onMinimize();
      return true;
    });
    return () => sub.remove();
  }, [expanded, onMinimize]);

  const pipSize = useMemo(() => pipDimensions(vw), [vw]);
  const bounds = useMemo(() => pipBounds({ width: vw, height: vh }, insets, pipSize), [vw, vh, insets, pipSize]);
  const target = useMemo(() => pipCornerPosition(corner, bounds), [corner, bounds]);

  const topBarHeight = insets.top + BAR;
  const expandedLeft = 16;
  const expandedWidth = Math.max(240, vw - expandedLeft * 2);
  const expandedVideoHeight = Math.round(expandedWidth / PIP_ASPECT);
  const expandedTop = topBarHeight + 8;

  const pipX = useSharedValue(target.x);
  const pipY = useSharedValue(target.y);
  const startX = useSharedValue(target.x);
  const startY = useSharedValue(target.y);

  useEffect(() => {
    if (reduceMotion) {
      pipX.set(withTiming(target.x, { duration: 140 }));
      pipY.set(withTiming(target.y, { duration: 140 }));
    } else {
      pipX.set(withSpring(target.x, springs.default));
      pipY.set(withSpring(target.y, springs.default));
    }
  }, [target.x, target.y, reduceMotion, pipX, pipY]);

  const { minX, maxX, minY, maxY } = bounds;
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!expanded)
        .minDistance(6)
        .onBegin(() => {
          startX.set(pipX.get());
          startY.set(pipY.get());
        })
        .onUpdate((e) => {
          pipX.set(Math.max(minX, Math.min(maxX, startX.get() + e.translationX)));
          pipY.set(Math.max(minY, Math.min(maxY, startY.get() + e.translationY)));
        })
        .onEnd((e) => {
          const px = pipX.get() + e.velocityX * 0.14;
          const py = pipY.get() + e.velocityY * 0.14;
          const isLeft = px < (minX + maxX) / 2;
          const isTop = py < (minY + maxY) / 2;
          const nextX = isLeft ? minX : maxX;
          const nextY = isTop ? minY : maxY;
          const nextCorner: PipCorner = isTop
            ? isLeft
              ? "top-left"
              : "top-right"
            : isLeft
              ? "bottom-left"
              : "bottom-right";
          if (reduceMotion) {
            pipX.set(withTiming(nextX, { duration: 140 }));
            pipY.set(withTiming(nextY, { duration: 140 }));
          } else {
            pipX.set(withSpring(nextX, springs.snap));
            pipY.set(withSpring(nextY, springs.snap));
          }
          runOnJS(onCorner)(nextCorner);
        }),
    [expanded, minX, maxX, minY, maxY, reduceMotion, onCorner, pipX, pipY, startX, startY],
  );

  const hostStyle = useAnimatedStyle(() => {
    if (expanded) {
      return {
        width: expandedWidth,
        height: expandedVideoHeight,
        transform: [{ translateX: expandedLeft }, { translateY: expandedTop }],
      };
    }
    return {
      width: pipSize.width,
      height: pipSize.height,
      transform: [{ translateX: pipX.value }, { translateY: pipY.value }],
    };
  }, [expanded, expandedLeft, expandedTop, expandedWidth, expandedVideoHeight, pipSize.width, pipSize.height]);

  const handOffToYouTube = () => {
    const id = video.videoId;
    onClose();
    openVideo(id);
  };

  const subtitle = [video.ministerName, video.referenceVerse].filter(Boolean).join(" · ");

  return (
    <View style={styles.layer} pointerEvents="box-none">
      {expanded ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.paper }]}>
          <View style={[styles.topBar, { height: topBarHeight, paddingTop: insets.top, borderBottomColor: c.hairline }]}>
            <Press
              onPress={() => {
                haptic.select();
                onMinimize();
              }}
              accessibilityRole="button"
              accessibilityLabel={t("Picture in picture")}
              style={[styles.pipPill, { backgroundColor: c.sunken }]}
              hitSlop={6}
            >
              <PictureInPicture size={17} color={c.ink} weight="bold" />
              <T v="subhead">{t("Picture in picture")}</T>
            </Press>
            <Press
              onPress={() => {
                haptic.select();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel={t("Close video")}
              style={[styles.roundBtn, { backgroundColor: c.sunken }]}
              hitSlop={8}
            >
              <X size={19} color={c.ink} weight="bold" />
            </Press>
          </View>

          <ScrollView
            style={[styles.detailsScroll, { marginTop: expandedVideoHeight + 16 }]}
            contentContainerStyle={[styles.detailsContent, { paddingBottom: insets.bottom + 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.meta}>
              <View style={styles.eyebrowRow}>
                {video.isLive ? <View style={[styles.liveDot, { backgroundColor: c.red }]} /> : null}
                <T v="label" color={video.isLive ? "red" : "ink2"}>
                  {video.isLive ? t("Live now") : t("Sermon")}
                </T>
              </View>
              <T v="title" accessibilityRole="header">{video.title}</T>
              {subtitle ? <T v="callout" color="ink2">{subtitle}</T> : null}
            </View>

            <View style={styles.companionSection}>
              <T v="label" color="ink2" style={styles.sectionLabel}>{t("Read or sing along")}</T>
              <View style={styles.companionGrid}>
                <Press
                  onPress={() => {
                    haptic.select();
                    onOpenBible();
                  }}
                  scaleTo={0.97}
                  accessibilityRole="button"
                  accessibilityLabel={t("Open Bible")}
                  style={[card, styles.companionCard]}
                >
                  <View style={[styles.companionBadge, { backgroundColor: c.sunken }]}>
                    <BookOpenText size={22} color={c.tint} weight="duotone" />
                  </View>
                  <T v="headline" numberOfLines={1}>{t("Open Bible")}</T>
                  <T v="footnote" color="ink2" numberOfLines={2}>{t("Keep watching in a small window")}</T>
                </Press>

                <Press
                  onPress={() => {
                    haptic.select();
                    onOpenHymns();
                  }}
                  scaleTo={0.97}
                  accessibilityRole="button"
                  accessibilityLabel={t("Open Hymns")}
                  style={[card, styles.companionCard]}
                >
                  <View style={[styles.companionBadge, { backgroundColor: c.sunken }]}>
                    <MusicNotesSimple size={22} color={c.tint} weight="duotone" />
                  </View>
                  <T v="headline" numberOfLines={1}>{t("Open Hymns")}</T>
                  <T v="footnote" color="ink2" numberOfLines={2}>{t("Sing along while watching")}</T>
                </Press>
              </View>
            </View>

            <View style={styles.actions}>
              <Button
                label={t("Watch on YouTube")}
                kind="quiet"
                icon={<ArrowUpRight size={17} color={c.tint} weight="bold" />}
                onPress={handOffToYouTube}
              />
            </View>
          </ScrollView>
        </View>
      ) : null}

      {/* Single persistent player surface: stays mounted across expanded and PiP transitions. */}
      <Animated.View
        testID={expanded ? "video-player-expanded" : "video-player-pip"}
        style={[
          styles.host,
          expanded ? styles.hostExpanded : styles.hostPip,
          hostStyle,
        ]}
      >
        {!expanded ? (
          <GestureDetector gesture={pan}>
            <View style={styles.pipBar}>
              <View style={styles.pipDragArea}>
                <DotsSixVertical size={14} color="rgba(246,243,237,0.65)" weight="bold" />
                {video.isLive ? <View style={[styles.pipLiveDot, { backgroundColor: "#E0675C" }]} /> : null}
                <T v="caption" numberOfLines={1} style={styles.pipTitle}>
                  {video.title}
                </T>
              </View>
              <View style={styles.pipActions}>
                <Pressable
                  onPress={() => {
                    haptic.select();
                    onExpand();
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={t("Expand video")}
                  style={styles.pipBtn}
                >
                  <ArrowsOutSimple size={15} color="#F6F3ED" weight="bold" />
                </Pressable>
                <Pressable
                  onPress={() => {
                    haptic.select();
                    onClose();
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={t("Close video")}
                  style={styles.pipBtn}
                >
                  <X size={15} color="#F6F3ED" weight="bold" />
                </Pressable>
              </View>
            </View>
          </GestureDetector>
        ) : null}

        <View style={styles.videoBox}>
          {failed ? (
            <View style={styles.fallback}>
              <T v={expanded ? "headline" : "caption"} center style={styles.fallbackTitle}>
                {t("Video couldn't load here")}
              </T>
              {expanded ? (
                <T v="footnote" center style={styles.fallbackText}>
                  {t("You can still open this video on YouTube, or check your internet connection.")}
                </T>
              ) : null}
              <Pressable
                onPress={handOffToYouTube}
                accessibilityRole="button"
                accessibilityLabel={t("Watch on YouTube")}
                style={styles.fallbackBtn}
              >
                <T v="caption" style={styles.fallbackBtnText}>{t("Watch on YouTube")}</T>
              </Pressable>
            </View>
          ) : (
            <VideoEmbed key={video.videoId} videoId={video.videoId} title={video.title} onError={() => setFailedVideoId(video.videoId)} />
          )}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pipPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  roundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  detailsScroll: {
    flex: 1,
  },
  detailsContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 22,
  },
  meta: {
    gap: 6,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  companionSection: {
    gap: 10,
  },
  sectionLabel: {
    marginLeft: 2,
  },
  companionGrid: {
    flexDirection: "row",
    gap: 12,
  },
  companionCard: {
    flex: 1,
    padding: 16,
    gap: 6,
  },
  companionBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  actions: {
    gap: 10,
    paddingTop: 4,
  },
  host: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
    backgroundColor: "#080A18",
  },
  hostExpanded: {
    borderRadius: 18,
  },
  hostPip: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    elevation: 10,
    boxShadow: "0px 8px 24px rgba(10,12,24,0.34)",
  },
  pipBar: {
    height: PIP_BAR_HEIGHT,
    backgroundColor: "#14182B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 6,
    paddingRight: 4,
    gap: 4,
  },
  pipDragArea: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minWidth: 0,
  },
  pipLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  pipTitle: {
    flex: 1,
    color: "#F6F3ED",
    fontSize: 11.5,
    lineHeight: 15,
  },
  pipActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  pipBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  videoBox: {
    flex: 1,
    backgroundColor: "#080A18",
  },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    gap: 8,
    backgroundColor: "#14182B",
  },
  fallbackTitle: {
    color: "#F6F3ED",
  },
  fallbackText: {
    color: "rgba(246,243,237,0.75)",
    maxWidth: 260,
  },
  fallbackBtn: {
    marginTop: 2,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "rgba(246,243,237,0.16)",
  },
  fallbackBtnText: {
    color: "#F6F3ED",
  },
});
