// Global in-app video player state: holds the active live stream or sermon so playback keeps
// running in a floating Picture-in-Picture window while the member opens the Bible or hymns.
import { router, usePathname } from "expo-router";
import { createContext, useCallback, useContext, useMemo, useReducer, type ReactNode } from "react";
import { initialVideoPlayerState, videoPlayerStep } from "../lib/pip.js";

export type PipCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
export type PlayerMode = "closed" | "expanded" | "pip";

export type ActiveVideo = {
  videoId: string;
  title: string;
  isLive?: boolean;
  ministerName?: string;
  referenceVerse?: string;
  sermonId?: string;
};

type PlayerState = {
  video: ActiveVideo | null;
  mode: PlayerMode;
  corner: PipCorner;
};

type PlayerContextValue = {
  video: ActiveVideo | null;
  mode: PlayerMode;
  corner: PipCorner;
  openVideoPlayer: (video: ActiveVideo) => void;
  minimizePlayer: () => void;
  expandPlayer: () => void;
  setCorner: (corner: PipCorner) => void;
  closePlayer: () => void;
  minimizeAndOpenBible: () => void;
  minimizeAndOpenHymns: () => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function VideoPlayerProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(
    videoPlayerStep as (s: PlayerState, a: unknown) => PlayerState,
    undefined,
    initialVideoPlayerState as () => PlayerState,
  );
  const pathname = usePathname();

  const openVideoPlayer = useCallback((video: ActiveVideo) => {
    dispatch({ type: "open", video });
  }, []);

  const minimizePlayer = useCallback(() => {
    dispatch({ type: "minimize" });
  }, []);

  const expandPlayer = useCallback(() => {
    dispatch({ type: "expand" });
  }, []);

  const setCorner = useCallback((corner: PipCorner) => {
    dispatch({ type: "corner", corner });
  }, []);

  const closePlayer = useCallback(() => {
    dispatch({ type: "close" });
  }, []);

  const minimizeAndOpenBible = useCallback(() => {
    dispatch({ type: "minimize" });
    if (!pathname.startsWith("/bible")) {
      router.navigate("/bible");
    }
  }, [pathname]);

  const minimizeAndOpenHymns = useCallback(() => {
    dispatch({ type: "minimize" });
    if (!pathname.startsWith("/hymn")) {
      router.navigate({ pathname: "/sermons", params: { view: "hymns" } });
    }
  }, [pathname]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      video: state.video,
      mode: state.mode,
      corner: state.corner,
      openVideoPlayer,
      minimizePlayer,
      expandPlayer,
      setCorner,
      closePlayer,
      minimizeAndOpenBible,
      minimizeAndOpenHymns,
    }),
    [state, openVideoPlayer, minimizePlayer, expandPlayer, setCorner, closePlayer, minimizeAndOpenBible, minimizeAndOpenHymns],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function useVideoPlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("useVideoPlayer must be used inside VideoPlayerProvider");
  return ctx;
}
