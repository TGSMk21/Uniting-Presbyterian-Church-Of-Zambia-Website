// A page's data from the shared cache-first store (src/lib/store.js): shows the saved copy at
// once, refreshes in the background, and says why when it can't.
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { appStore } from "../platform/store";

export type Entry<D> = {
  data: D | null;
  fetchedAt: number | null;
  source: "none" | "api" | "cache" | "offline";
  status: "loading" | "refreshing" | "ready";
  error: null | "slow" | "unreachable" | "server";
};
type Resource = { key: string; path: string; maxAgeMs: number; validate: (d: unknown) => boolean };

const LOADING = { data: null, fetchedAt: null, source: "none", status: "loading", error: null } as const;
const EMPTY = { ...LOADING, status: "ready" } as const;

export function useResource<D = any>(resource: Resource | null) {
  const key = resource?.key ?? null;
  const ref = useRef(resource);
  useEffect(() => {
    ref.current = resource;
  });
  const subscribe = useCallback((fn: () => void) => (key ? appStore.subscribe(key, fn) : () => {}), [key]);
  const snapshot = useCallback(() => (key ? appStore.peek(key) ?? LOADING : EMPTY), [key]);
  const entry = useSyncExternalStore(subscribe, snapshot) as Entry<D>;
  useEffect(() => {
    if (ref.current) void appStore.load(ref.current);
  }, [key]);
  const refresh = useCallback(() => (ref.current ? appStore.load(ref.current, { force: true }) : Promise.resolve()), []);
  return { ...entry, refresh };
}
