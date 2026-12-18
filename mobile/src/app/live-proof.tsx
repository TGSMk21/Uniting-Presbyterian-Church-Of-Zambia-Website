// The stream proof (docs/design/STAFF-APP.md, T30): proves the phone can send its camera and
// sound to a streaming server and stay live through a dropped signal, before the Go live screen
// is built on it (T31). It works only in the stream-proof build (.github/workflows/stream-proof.yml),
// which sets EXPO_PUBLIC_STREAM_PROOF_URL to a test server on the CI machine. In every other build
// this address goes straight home and nothing is sent anywhere.
import { useKeepAwake } from "expo-keep-awake";
import { ExpoLiveStreamPublisherView, type LiveStreamPublisherRef } from "expo-live-stream";
import { Redirect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { connectionWords, eventFromLibrary, liveStep, quality, readyState } from "../lib/live.js";
import { T } from "../ui/Text";

const TARGET = String(process.env.EXPO_PUBLIC_STREAM_PROOF_URL || "");
// The emulator has no hardware video encoder, so CI proves Standard; Clear is proven on a phone (T31).
const QUALITY = quality(String(process.env.EXPO_PUBLIC_STREAM_PROOF_QUALITY || "clear"));

export default function LiveProof() {
  if (!TARGET) return <Redirect href="/" />;
  return <Proof />;
}

async function askForCameraAndMicrophone() {
  if (Platform.OS !== "android") return false;
  const answers = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ]);
  return Object.values(answers).every((answer) => answer === PermissionsAndroid.RESULTS.GRANTED);
}

function Proof() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const publisher = useRef<LiveStreamPublisherRef>(null);
  const live = useRef(readyState());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The retry timer calls the latest apply through this, as apply schedules it.
  const applyLater = useRef<(event: string) => void>(() => {});
  const [shown, setShown] = useState(readyState());
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [library, setLibrary] = useState("idle");
  const [bitrate, setBitrate] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    askForCameraAndMicrophone().then(setAllowed, () => setAllowed(false));
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(tick);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const apply = useCallback((event: string) => {
    const { state, action } = liveStep(live.current, event, Date.now());
    live.current = state;
    setShown(state);
    if (action === "connect") publisher.current?.start(TARGET);
    else if (action === "stop") publisher.current?.stop();
    else if (action && typeof action === "object") {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => applyLater.current("retry"), action.wait);
    }
  }, []);
  useEffect(() => {
    applyLater.current = apply;
  }, [apply]);

  // The CI proof reads the state from the device's log: Android's screen reader (uiautomator)
  // can't read a screen with a moving camera picture (stream proof run 5).
  useEffect(() => {
    console.log(`[proof] ${shown.phase} | ${connectionWords(shown, Date.now())} | library ${library}`);
  }, [shown, library]);

  const going = shown.phase === "connecting" || shown.phase === "live" || shown.phase === "reconnecting";

  return (
    <View style={styles.page}>
      {allowed && (
        <ExpoLiveStreamPublisherView
          ref={publisher}
          style={StyleSheet.absoluteFill}
          url={TARGET}
          frontCamera={false}
          videoWidth={QUALITY.videoWidth}
          videoHeight={QUALITY.videoHeight}
          videoBitrate={QUALITY.videoBitrate}
          videoFps={QUALITY.videoFps}
          audioBitrate={QUALITY.audioBitrate}
          onStreamStateChanged={(e) => {
            setLibrary(e.nativeEvent.state);
            const event = eventFromLibrary(e.nativeEvent.state);
            if (event) apply(event);
          }}
          onBitrateUpdate={(e) => setBitrate(e.nativeEvent.bitrate)}
        />
      )}
      <View style={[styles.panel, { paddingTop: insets.top + 12 }]}>
        <T v="headline" style={styles.light}>Stream proof</T>
        <T v="callout" style={styles.light}>{connectionWords(shown, now)}</T>
        <T v="footnote" style={styles.dim}>{`Library: ${library}. Sending ${Math.round(bitrate / 1000)} kbit/s.`}</T>
        {allowed === false && <T v="callout" style={styles.light}>The camera and microphone weren&apos;t allowed.</T>}
      </View>
      <View style={[styles.actions, { paddingBottom: insets.bottom + 24 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={going ? "End" : "Start"}
          disabled={!allowed}
          onPress={() => apply(going ? "end" : "start")}
          style={[styles.button, going && styles.end, !allowed && styles.off]}
        >
          <T v="button" style={styles.light}>{going ? "End" : "Start"}</T>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#000" },
  panel: { paddingHorizontal: 20, paddingBottom: 12, gap: 4, backgroundColor: "rgba(0,0,0,0.55)" },
  actions: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" },
  button: { minWidth: 160, paddingVertical: 16, paddingHorizontal: 32, borderRadius: 999, backgroundColor: "#1F7A4D", alignItems: "center" },
  end: { backgroundColor: "#B3261E" },
  off: { opacity: 0.4 },
  light: { color: "#fff" },
  dim: { color: "rgba(255,255,255,0.75)" },
});
