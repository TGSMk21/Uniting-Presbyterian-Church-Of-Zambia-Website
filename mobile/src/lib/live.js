// Going live from the phone (docs/design/STAFF-APP.md, "Going live"). Plain logic, kept apart
// from the screen so it can be tested: the quality choices, and staying live when the signal
// drops (the app keeps trying for two minutes before it gives up and says so).

export const KEEP_TRYING_MS = 2 * 60 * 1000;
// Wait a little longer after each failed try, then keep trying every 5 seconds.
const WAITS_MS = [2000, 3000, 5000];

// Clear is the default. Bitrates are YouTube's own advice for each size.
export const QUALITIES = {
  standard: {
    label: "Standard",
    note: "480p, about 0.5 GB an hour",
    videoWidth: 854,
    videoHeight: 480,
    videoBitrate: 1_000_000,
    videoFps: 30,
    audioBitrate: 96_000,
  },
  clear: {
    label: "Clear",
    note: "720p, about 1.1 GB an hour",
    videoWidth: 1280,
    videoHeight: 720,
    videoBitrate: 2_500_000,
    videoFps: 30,
    audioBitrate: 128_000,
  },
};
export const DEFAULT_QUALITY = "clear";

export function quality(name) {
  return QUALITIES[name] ?? QUALITIES[DEFAULT_QUALITY];
}

// phase: "ready" (not started), "connecting" (first try), "live", "reconnecting" (the signal
// dropped; trying again), "lost" (two minutes without a signal), "ended" (someone pressed End).
export function readyState() {
  return { phase: "ready", tries: 0, droppedAt: null, liveSince: null, waiting: false };
}

// One step: the new state and what the screen must do ("connect", "stop", { wait: ms } or null).
export function liveStep(state, event, now) {
  switch (event) {
    case "start":
      if (state.phase === "live" || state.phase === "connecting" || state.phase === "reconnecting") {
        return { state, action: null };
      }
      return { state: { ...readyState(), phase: "connecting" }, action: "connect" };

    case "connected":
      if (state.phase !== "connecting" && state.phase !== "reconnecting") return { state, action: null };
      return {
        state: { ...state, phase: "live", tries: 0, droppedAt: null, waiting: false, liveSince: state.liveSince ?? now },
        action: null,
      };

    case "dropped": {
      if (!["live", "connecting", "reconnecting"].includes(state.phase)) return { state, action: null };
      // The library can report one drop twice (failed, then disconnected): one wait is enough.
      if (state.waiting) return { state, action: null };
      const droppedAt = state.droppedAt ?? now;
      const left = droppedAt + KEEP_TRYING_MS - now;
      if (left <= 0) {
        return { state: { ...state, phase: "lost", droppedAt, waiting: false }, action: "stop" };
      }
      const wait = Math.min(WAITS_MS[Math.min(state.tries, WAITS_MS.length - 1)], left);
      return {
        state: { ...state, phase: "reconnecting", droppedAt, tries: state.tries + 1, waiting: true },
        action: { wait },
      };
    }

    case "retry":
      if (state.phase !== "reconnecting" || !state.waiting) return { state, action: null };
      return { state: { ...state, waiting: false }, action: "connect" };

    case "end":
      if (state.phase === "ready" || state.phase === "ended") return { state, action: null };
      return { state: { ...state, phase: "ended", waiting: false }, action: "stop" };

    default:
      return { state, action: null };
  }
}

// The streaming library's states (expo-live-stream), as events for liveStep.
export function eventFromLibrary(streamState) {
  if (streamState === "streaming") return "connected";
  if (streamState === "failed" || streamState === "disconnected" || streamState === "auth_error") return "dropped";
  return null;
}

// "4:05" or "1:02:05".
export function clock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

// What the screen says about the connection.
export function connectionWords(state, now) {
  switch (state.phase) {
    case "ready":
      return "Not live yet";
    case "connecting":
      return "Connecting to YouTube";
    case "live":
      return `Live for ${clock(now - state.liveSince)}`;
    case "reconnecting": {
      const left = Math.max(0, state.droppedAt + KEEP_TRYING_MS - now);
      return `The signal dropped. Trying again for ${clock(left)} more`;
    }
    case "lost":
      return "The signal was lost for two minutes, so the stream stopped";
    case "ended":
      return "The stream has ended";
    default:
      return "";
  }
}
