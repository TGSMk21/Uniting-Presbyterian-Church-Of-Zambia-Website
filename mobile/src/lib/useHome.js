import { useCallback, useEffect, useRef, useState } from "react";
import { getPrefs } from "./storage.js";
import { loadHome } from "./home.js";
import { useForegroundRefresh } from "./useContent.js";

export function useHome(branchSlug) {
  const [prefs] = useState(() => getPrefs());
  const branchRef = useRef(branchSlug);
  const [state, setState] = useState({ status: "loading", data: null, source: "none", fetchedAt: null });
  const [loadedBranch, setLoadedBranch] = useState(branchSlug);
  if (loadedBranch !== branchSlug) {
    setLoadedBranch(branchSlug);
    setState({ status: "loading", data: null, source: "none", fetchedAt: null });
  }

  useEffect(() => {
    branchRef.current = branchSlug;
  }, [branchSlug]);

  const refresh = useCallback(async () => {
    const result = await loadHome({ prefs, branchSlug: branchRef.current });
    setState({ status: "ready", ...result });
    return result;
  }, [prefs]);

  useEffect(() => {
    let alive = true;
    loadHome({ prefs, branchSlug }).then((result) => {
      if (alive) setState({ status: "ready", ...result });
    });
    return () => {
      alive = false;
    };
  }, [branchSlug, prefs]);

  useForegroundRefresh(useCallback(() => {
    setState((current) => (current.data ? { ...current, status: "refreshing" } : current));
    refresh();
  }, [refresh]));

  const pullRefresh = useCallback(async () => {
    setState((current) => (current.data ? { ...current, status: "refreshing" } : current));
    await refresh();
  }, [refresh]);

  return { ...state, refresh, pullRefresh };
}
