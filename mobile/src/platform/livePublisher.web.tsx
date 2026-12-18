// The web build has no camera stream: it is only used to test the app's screens in a browser
// (members use the Android app). This stand-in answers as the phone's would, so the Go live screen
// can be walked through end to end. The test reads what it was asked from window.__upczLive, and
// can drop the signal with window.__upczLive.drop().
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { T } from "../ui/Text";

export type LivePublisherRef = {
  start: (url?: string) => void;
  stop: () => void;
  switchCamera: () => void;
  toggleFlash: () => void;
  toggleMute: () => void;
};

type StateEvent = { nativeEvent: { state: string } };
type Props = ViewProps & {
  url?: string;
  frontCamera?: boolean;
  videoWidth?: number;
  videoHeight?: number;
  videoBitrate?: number;
  videoFps?: number;
  audioBitrate?: number;
  onStreamStateChanged?: (event: StateEvent) => void;
  onBitrateUpdate?: (event: { nativeEvent: { bitrate: number } }) => void;
};

type Record = { starts: string[]; stops: number; settings: object; drop: () => void };

export const LivePublisher = forwardRef<LivePublisherRef, Props>(function LivePublisher(props, ref) {
  const { style, onBitrateUpdate, frontCamera, videoWidth, videoHeight, videoBitrate, videoFps, audioBitrate } = props;
  const latest = useRef(props);
  const [record] = useState<Record>(() => ({
    starts: [], stops: 0, settings: {},
    drop: () => latest.current.onStreamStateChanged?.({ nativeEvent: { state: "failed" } }),
  }));
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    record.settings = { frontCamera, videoWidth, videoHeight, videoBitrate, videoFps, audioBitrate };
    (globalThis as { __upczLive?: Record }).__upczLive = record;
  }, [record, frontCamera, videoWidth, videoHeight, videoBitrate, videoFps, audioBitrate]);
  const say = (state: string) => latest.current.onStreamStateChanged?.({ nativeEvent: { state } });

  useImperativeHandle(ref, () => ({
    start(url?: string) {
      record.starts.push(String(url ?? ""));
      say("connecting");
      setTimeout(() => {
        say("streaming");
        onBitrateUpdate?.({ nativeEvent: { bitrate: videoBitrate ?? 1000000 } });
      }, 600);
    },
    stop() {
      record.stops += 1;
      say("stopped");
    },
    switchCamera() {},
    toggleFlash() {},
    toggleMute() {},
  }));

  return (
    <View style={[style, styles.stand]}>
      <T v="footnote" style={styles.words}>Camera (the web build&apos;s stand-in)</T>
    </View>
  );
});

const styles = StyleSheet.create({
  stand: { backgroundColor: "#2B3A2F", alignItems: "center", justifyContent: "center" },
  words: { color: "rgba(255,255,255,0.6)" },
});
