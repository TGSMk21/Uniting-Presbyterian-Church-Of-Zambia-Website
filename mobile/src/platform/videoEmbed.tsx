// In-app YouTube player for Android and iOS using react-native-webview.
// Passes the church's HTTPS origin as baseUrl so YouTube receives a valid Referer header
// and plays inline without leaving the app.
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { isAllowedEmbedUrl, normalizeOrigin, youtubeEmbedHtml } from "../lib/pip.js";
import { SITE_URL } from "../lib/staff.js";

export type VideoEmbedProps = {
  videoId: string;
  title?: string;
  onError?: () => void;
};

export function VideoEmbed({ videoId, onError }: VideoEmbedProps) {
  const origin = useMemo(() => normalizeOrigin(SITE_URL), []);
  const source = useMemo(
    () => ({ html: youtubeEmbedHtml(videoId, origin), baseUrl: origin }),
    [videoId, origin],
  );

  return (
    <View style={styles.frame}>
      <WebView
        source={source}
        originWhitelist={["https://*", "http://*"]}
        style={styles.webview}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        mixedContentMode="compatibility"
        bounces={false}
        scrollEnabled={false}
        overScrollMode="never"
        onShouldStartLoadWithRequest={(req) => isAllowedEmbedUrl(req.url, origin)}
        onError={() => onError?.()}
        onHttpError={(e) => {
          if (e.nativeEvent.statusCode >= 400) onError?.();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: "#080A18", overflow: "hidden" },
  webview: { flex: 1, backgroundColor: "#080A18" },
});
