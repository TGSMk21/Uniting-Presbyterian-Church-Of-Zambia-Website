// The stream proof (docs/design/STAFF-APP.md, T30 and T31): proves the phone can send its camera
// and sound to a streaming server and stay live through a dropped signal, using the same camera
// screen staff go live with (src/ui/LiveStage.tsx). It works only in the stream-proof build
// (.github/workflows/stream-proof.yml), which sets EXPO_PUBLIC_STREAM_PROOF_URL to a test server
// on the CI machine. In every other build this address goes straight home and nothing is sent.
import { Redirect } from "expo-router";
import { useCallback } from "react";
import { connectionWords, quality } from "../lib/live.js";
import { LiveStage, type LiveState } from "../ui/LiveStage";

const TARGET = String(process.env.EXPO_PUBLIC_STREAM_PROOF_URL || "");
// The emulator has no hardware video encoder, so CI proves Standard; Clear is proven on a phone.
const QUALITY = quality(String(process.env.EXPO_PUBLIC_STREAM_PROOF_QUALITY || "clear"));

export default function LiveProof() {
  // The CI proof reads the state from the device's log: Android's screen reader (uiautomator)
  // can't read a screen with a moving camera picture (stream proof run 5).
  const onState = useCallback((shown: LiveState, library: string) => {
    console.log(`[proof] ${shown.phase} | ${connectionWords(shown, Date.now())} | library ${library}`);
  }, []);
  if (!TARGET) return <Redirect href="/" />;
  return (
    <LiveStage
      quality={QUALITY}
      title="Stream proof"
      connect={async () => TARGET}
      onEnd={() => {}}
      onState={onState}
    />
  );
}
