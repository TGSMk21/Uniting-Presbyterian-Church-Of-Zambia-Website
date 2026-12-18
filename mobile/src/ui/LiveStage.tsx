// The camera while going live (docs/design/STAFF-APP.md, T31): the picture, a clear Start, the
// red Live mark with the time, how the connection is doing, and End. When the signal drops it
// keeps trying for two minutes (src/lib/live.js). The Go live screen and the stream proof
// (src/app/live-proof.tsx, checked on the emulator in CI) both use it.
import { useKeepAwake } from "expo-keep-awake";
import { usePreventRemove } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking, PermissionsAndroid, Platform, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { connectionWords, eventFromLibrary, liveStep, quality as qualityOf, readyState } from "../lib/live.js";
import { liveMark } from "../lib/goLive.js";
import { LivePublisher, type LivePublisherRef } from "../platform/livePublisher";
import { sideways, upright } from "../platform/orientation";
import { X } from "./icons";
import { T } from "./Text";

export type LiveState = ReturnType<typeof readyState>;
type Quality = ReturnType<typeof qualityOf>;

type Props = {
  quality: Quality;
  front?: boolean;
  title: string;
  // Asks for where to send the stream (the server makes the YouTube broadcast). Null: it said no,
  // and the reason is in `problem`.
  connect: () => Promise<string | null>;
  // After the phone has stopped sending: tell the server the service is over.
  onEnd: () => Promise<void> | void;
  onLeave?: () => void;
  problem?: string | null;
  // What YouTube shows, from the server.
  youtube?: string;
  onState?: (state: LiveState, library: string) => void;
};

async function cameraAndMicrophone() {
  if (Platform.OS !== "android") return true;
  const answers = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ]);
  return Object.values(answers).every((answer) => answer === PermissionsAndroid.RESULTS.GRANTED);
}

const going = (phase: string) => phase === "connecting" || phase === "live" || phase === "reconnecting";

export function LiveStage({ quality, front = false, title, connect, onEnd, onLeave, problem, youtube, onState }: Props) {
  // Leaving before the phone has kept the screen on is fine: nothing to undo.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  const insets = useSafeAreaInsets();
  const publisher = useRef<LivePublisherRef>(null);
  const live = useRef(readyState());
  const url = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The retry timer calls the latest apply through this, as apply schedules it.
  const applyLater = useRef<(event: string) => void>(() => {});
  const [shown, setShown] = useState(readyState());
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [turned, setTurned] = useState(false);
  const [library, setLibrary] = useState("idle");
  const [bitrate, setBitrate] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [asking, setAsking] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // Sideways first, then the camera, so the camera starts the right way up.
  useEffect(() => {
    let current = true;
    void sideways().then(async () => {
      if (!current) return;
      setTurned(true);
      setAllowed(await cameraAndMicrophone().catch(() => false));
    });
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      current = false;
      clearInterval(tick);
      if (timer.current) clearTimeout(timer.current);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      void upright();
    };
  }, []);

  const apply = useCallback((event: string) => {
    const { state, action } = liveStep(live.current, event, Date.now());
    live.current = state;
    setShown(state);
    if (action === "connect") publisher.current?.start(url.current);
    else if (action === "stop") {
      publisher.current?.stop();
      setBitrate(0);
    } else if (action && typeof action === "object") {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => applyLater.current("retry"), action.wait);
    }
  }, []);
  useEffect(() => {
    applyLater.current = apply;
  }, [apply]);

  useEffect(() => {
    onState?.(shown, library);
  }, [shown, library, onState]);

  const start = async () => {
    if (asking) return;
    // Trying again after the signal was lost goes back to the same broadcast.
    if (!url.current) {
      setAsking(true);
      const address = await connect().catch(() => null);
      setAsking(false);
      if (!address) return;
      url.current = address;
    }
    apply("start");
  };

  const end = async () => {
    if (!confirming && going(live.current.phase)) {
      setConfirming(true);
      confirmTimer.current = setTimeout(() => setConfirming(false), 4000);
      return;
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    setConfirming(false);
    apply("end");
    await onEnd();
  };

  // A live service is ended with End, not by leaving the screen.
  usePreventRemove(going(shown.phase) && Platform.OS !== "web", () => {
    Alert.alert("The service is still live", "End it with the End button first.");
  });

  const phase = shown.phase;
  const mark = liveMark(shown, now);
  const words = connectionWords(shown, now);
  // Only while the picture is actually going out: after a drop the last figure is stale.
  const sending = phase === "live" && bitrate > 0 ? `Sending ${(bitrate / 1e6).toFixed(1)} Mbit/s` : "";
  const status = [words, sending].filter(Boolean).join(" · ");
  const pad = { paddingLeft: insets.left + 20, paddingRight: insets.right + 20 };

  let label = "Start";
  let onPress: (() => void) | undefined = () => void start();
  let tone: ViewStyle = styles.start;
  if (going(phase)) {
    label = confirming ? "Tap again to end" : "End";
    onPress = () => void end();
    tone = styles.end;
  } else if (phase === "lost") {
    label = "Try again";
  } else if (phase === "ended") {
    label = "Ended";
    onPress = undefined;
    tone = styles.done;
  }

  return (
    <View style={styles.page}>
      {turned && allowed && (
        <LivePublisher
          ref={publisher}
          style={StyleSheet.absoluteFill}
          frontCamera={front}
          videoWidth={quality.videoWidth}
          videoHeight={quality.videoHeight}
          videoBitrate={quality.videoBitrate}
          videoFps={quality.videoFps}
          audioBitrate={quality.audioBitrate}
          onStreamStateChanged={(e) => {
            setLibrary(e.nativeEvent.state);
            const event = eventFromLibrary(e.nativeEvent.state);
            if (event) apply(event);
          }}
          onBitrateUpdate={(e) => setBitrate(e.nativeEvent.bitrate)}
        />
      )}
      <View style={[styles.top, pad, { paddingTop: insets.top + 12 }]}>
        <View style={styles.row}>
          {mark ? (
            <View style={styles.mark} accessibilityLabel={`Live for ${mark.slice(5)}`}>
              <View style={styles.dot} />
              <T v="label" style={styles.light}>{mark}</T>
            </View>
          ) : null}
          <T v="headline" style={[styles.light, styles.flex]} numberOfLines={1}>{title}</T>
          {onLeave && !going(phase) ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Close the camera" onPress={onLeave} hitSlop={12}>
              <X size={24} color="#fff" />
            </Pressable>
          ) : null}
        </View>
        <T v="callout" style={styles.light}>{status}</T>
        {youtube && phase === "live" ? <T v="footnote" style={styles.dim}>{youtube}</T> : null}
        {allowed === false && (
          <View style={styles.gap}>
            <T v="callout" style={styles.light}>
              UPCZ needs the camera and microphone to go live. Allow them in the phone&apos;s settings for UPCZ.
            </T>
            <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={styles.link}>
              <T v="subhead" style={styles.light}>Open the phone&apos;s settings</T>
            </Pressable>
          </View>
        )}
        {problem ? <T v="callout" style={[styles.light, styles.problem]}>{problem}</T> : null}
      </View>
      <View style={[styles.actions, pad, { paddingBottom: insets.bottom + 20 }]}>
        {phase === "lost" ? (
          <Pressable accessibilityRole="button" accessibilityLabel="End the service" onPress={() => void end()}
            style={[styles.button, styles.quiet]}>
            <T v="button" style={styles.light}>End the service</T>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={!allowed || asking || phase === "ended"}
          onPress={onPress}
          style={[styles.button, tone, (!allowed || asking) && styles.off]}
        >
          <T v="button" style={styles.light}>{asking ? "Starting" : label}</T>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#000" },
  top: { gap: 4, paddingBottom: 12, backgroundColor: "rgba(0,0,0,0.5)" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  flex: { flex: 1 },
  mark: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#C62828", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#fff" },
  light: { color: "#fff" },
  dim: { color: "rgba(255,255,255,0.8)" },
  problem: { marginTop: 6 },
  gap: { gap: 8, marginTop: 6 },
  link: { alignSelf: "flex-start", paddingVertical: 6 },
  actions: { position: "absolute", right: 0, bottom: 0, flexDirection: "row", gap: 12, alignItems: "center" },
  button: { minWidth: 150, paddingVertical: 16, paddingHorizontal: 28, borderRadius: 999, alignItems: "center" },
  start: { backgroundColor: "#1F7A4D" },
  end: { backgroundColor: "#B3261E" },
  quiet: { backgroundColor: "rgba(255,255,255,0.18)" },
  off: { opacity: 0.45 },
  // Readable over a bright picture, but plainly not a button any more.
  done: { backgroundColor: "rgba(0,0,0,0.6)" },
});
