// One sermon: the picture large, the facts set like a service sheet, and one clear action.
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { formatDuration } from "../../lib/events.js";
import { isFaved, sermonFavItem } from "../../lib/favourites.js";
import { openVideo, youtubeWatchUrl } from "../../platform/links";
import { shareText } from "../../platform/share";
import { useApp } from "../../state/app";
import { useSermon } from "../../state/lookup";
import { useVideoPlayer } from "../../state/player";
import { Empty, HeartButton, Rise } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { ArrowUpRight, Play, ShareNetwork } from "../../ui/icons";
import { VideoPicture } from "../../ui/Media";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { useT } from "../../state/language";
import { formatDate } from "../../lib/i18n/index.js";

const longDate = (iso: string) =>
  formatDate(String(iso).slice(0, 10), "full");

export default function SermonPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { sermon, loading } = useSermon(id);
  const { favs, toggleFav, profile } = useApp();
  const { openVideoPlayer } = useVideoPlayer();
  const { c } = useTheme();
  const t = useT();

  if (!sermon) {
    return (
      <Screen title={t("Sermon")} back>
        {loading ? null : <Empty title={t("This sermon isn't on this phone")} text={t("Connect to the internet and open Sermons again.")} />}
      </Screen>
    );
  }

  const facts = [
    sermon.minister_name ? [t("Preacher"), sermon.minister_name] : null,
    [t("Preached"), longDate(sermon.preached_at)],
    sermon.reference_verse ? [t("Reading"), sermon.reference_verse] : null,
    formatDuration(sermon.duration) ? [t("Length"), formatDuration(sermon.duration)] : null,
  ].filter(Boolean) as [string, string][];

  const playInApp = () => {
    if (!sermon.video_id) return;
    openVideoPlayer({
      videoId: sermon.video_id,
      title: sermon.title,
      isLive: !!sermon.is_live,
      ministerName: sermon.minister_name,
      referenceVerse: sermon.reference_verse,
      sermonId: String(sermon.id),
    });
  };

  const share = () =>
    void shareText({
      title: sermon.title,
      text: [sermon.title, sermon.reference_verse, sermon.video_id ? youtubeWatchUrl(sermon.video_id) : ""].filter(Boolean).join("\n"),
    });

  return (
    <Screen
      title={sermon.title}
      eyebrow={sermon.is_live ? t("Live now") : t("Sermon")}
      titleLines={4}
      back
      right={
        <HeartButton
          on={isFaved(favs, "sermons", sermon.id)}
          onToggle={() => toggleFav("sermons", sermonFavItem(sermon, profile.branchSlug))}
          label={t("Keep this sermon in favourites")}
        />
      }
    >
      <Rise i={0} style={styles.pad}>
        {sermon.video_id ? (
          <Press onPress={playInApp} scaleTo={0.98} accessibilityLabel={sermon.is_live ? t("Watch live") : t("Watch now")}>
            <VideoPicture videoId={sermon.video_id} duration={sermon.duration} live={sermon.is_live} big radius={22} />
          </Press>
        ) : null}
      </Rise>
      <Rise i={1} style={styles.body}>
        <View style={[styles.facts, { borderTopColor: c.hairline }]}>
          {facts.map(([k, v]) => (
            <View key={k} style={[styles.fact, { borderBottomColor: c.hairline }]}>
              <T v="label" color="ink3" style={styles.factKey}>{k}</T>
              <T v="callout" style={styles.factValue}>{v}</T>
            </View>
          ))}
        </View>
      </Rise>
      <Rise i={2} style={styles.actions}>
        {sermon.video_id ? (
          <>
            <Button
              label={sermon.is_live ? t("Watch live") : t("Watch now")}
              icon={<Play size={18} color={c.onPrimary} weight="fill" />}
              onPress={playInApp}
            />
            <Button
              label={t("Watch on YouTube")}
              kind="quiet"
              icon={<ArrowUpRight size={18} color={c.tint} weight="bold" />}
              onPress={() => openVideo(sermon.video_id)}
            />
            <Button label={t("Share the video")} kind="quiet" icon={<ShareNetwork size={18} color={c.tint} />} onPress={share} />
          </>
        ) : (
          <T v="callout" color="ink2" center>{t("No video is linked to this sermon yet.")}</T>
        )}
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16 },
  body: { paddingHorizontal: 20, paddingTop: 22 },
  facts: { borderTopWidth: StyleSheet.hairlineWidth },
  fact: { flexDirection: "row", paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12, alignItems: "baseline" },
  factKey: { width: 88 },
  factValue: { flex: 1 },
  actions: { paddingHorizontal: 20, paddingTop: 26, gap: 10 },
});
