// Web build stand-in for the in-app YouTube player: renders a standard iframe with the
// current page origin so playback and Picture-in-Picture work cleanly in browser tests.
import { createElement, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { normalizeOrigin, youtubeEmbedUrl } from "../lib/pip.js";
import { SITE_URL } from "../lib/staff.js";

export type VideoEmbedProps = {
  videoId: string;
  title?: string;
  onError?: () => void;
};

export function VideoEmbed({ videoId, title, onError }: VideoEmbedProps) {
  const origin = useMemo(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      return normalizeOrigin(window.location.origin);
    }
    return normalizeOrigin(SITE_URL);
  }, []);
  const src = useMemo(() => youtubeEmbedUrl(videoId, origin), [videoId, origin]);

  return (
    <View style={styles.frame}>
      {createElement("iframe", {
        src,
        title: title || "UPCZ video",
        allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
        allowFullScreen: true,
        referrerPolicy: "strict-origin-when-cross-origin",
        onError: () => onError?.(),
        style: {
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          border: 0,
          backgroundColor: "#080A18",
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: "#080A18", overflow: "hidden" },
});
