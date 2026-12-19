// What the app remembers about the person, shared by every page: who they are and their
// branch, favourites, notices read and events added. All of it lives on the phone only.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { FALLBACK_BRANCHES, loadBranches } from "../lib/api.js";
import { readAdded, toggleAdded as toggleAddedIn } from "../lib/calendarStore.js";
import { readFavs, toggleFav as toggleFavIn, emptyFavs } from "../lib/favourites.js";
import { markManyRead, markRead as markReadIn, readMarks, READ_ANNOUNCEMENTS, SEEN_EVENTS } from "../lib/marks.js";
import { emptyProfile, profileFromForm } from "../lib/profile.js";
import { KEYS, readFlag, readJSON, writeFlag, writeJSON } from "../lib/storage.js";
import { wipeLocalData } from "../lib/wipe.js";
import { prefs } from "../platform/prefs";
import { cancelAllReminders } from "../platform/reminders";
import { appBlobs, appStore } from "../platform/store";

export type Profile = { name: string; branchSlug: string; email: string };
export type Branch = { slug: string; name: string; lat?: number; lng?: number };
type Favs = ReturnType<typeof emptyFavs>;
type FavKind = "messages" | "verses" | "sermons" | "hymns";

type AppValue = {
  ready: boolean;
  firstRunDone: boolean;
  profile: Profile;
  branches: Branch[];
  branchName: string;
  saveProfile: (p: Partial<Profile>) => Promise<void>;
  finishFirstRun: (p: Profile) => Promise<void>;
  favs: Favs;
  toggleFav: (kind: FavKind, item: Record<string, unknown>) => Promise<boolean>;
  marks: string[];
  markRead: (id: number | string) => void;
  seenEvents: string[];
  markEventsSeen: (ids: (number | string)[]) => void;
  added: string[];
  toggleAdded: (id: number | string) => Promise<string[]>;
  wipe: () => Promise<void>;
};

const AppContext = createContext<AppValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [firstRunDone, setFirstRunDone] = useState(false);
  const [profile, setProfile] = useState<Profile>(emptyProfile());
  const [branches, setBranches] = useState<Branch[]>(FALLBACK_BRANCHES);
  const [favs, setFavs] = useState<Favs>(emptyFavs());
  const [marks, setMarks] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [seenEvents, setSeenEvents] = useState<string[]>([]);

  useEffect(() => {
    void (async () => {
      const [done, saved, f, m, a, seen] = await Promise.all([
        readFlag(prefs, KEYS.firstRunDone),
        readJSON(prefs, KEYS.profile, null),
        readFavs(prefs),
        readMarks(prefs, READ_ANNOUNCEMENTS),
        readAdded(prefs),
        readMarks(prefs, SEEN_EVENTS),
      ]);
      setProfile({ ...emptyProfile(), ...profileFromForm(saved ?? {}) });
      setFirstRunDone(done && Boolean(saved?.branchSlug));
      setFavs(f);
      setMarks(m);
      setAdded(a);
      setSeenEvents(seen);
      setReady(true);
    })();
    void loadBranches({ prefs, fetchImpl: undefined }).then(({ branches: list }) => setBranches(list));
  }, []);

  // Coming back to the app refreshes whatever is on screen.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void appStore.refreshWatched();
    });
    return () => sub.remove();
  }, []);

  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  const saveProfile = useCallback(async (patch: Partial<Profile>) => {
    const next: Profile = profileFromForm({ ...profileRef.current, ...patch });
    profileRef.current = next;
    setProfile(next);
    await writeJSON(prefs, KEYS.profile, next);
  }, []);

  const finishFirstRun = useCallback(async (p: Profile) => {
    const clean = profileFromForm(p);
    await writeJSON(prefs, KEYS.profile, clean);
    await writeFlag(prefs, KEYS.firstRunDone, true);
    setProfile(clean);
    setFirstRunDone(true);
  }, []);

  const toggleFav = useCallback(async (kind: FavKind, item: Record<string, unknown>) => {
    const { favs: next, on } = await toggleFavIn(prefs, kind, item);
    setFavs(next);
    return on;
  }, []);

  const markRead = useCallback((id: number | string) => {
    void markReadIn(prefs, READ_ANNOUNCEMENTS, id).then(setMarks);
  }, []);

  const markEventsSeen = useCallback((ids: (number | string)[]) => {
    if (ids.length) void markManyRead(prefs, SEEN_EVENTS, ids).then(setSeenEvents);
  }, []);

  const toggleAdded = useCallback(async (id: number | string) => {
    const next = await toggleAddedIn(prefs, id);
    setAdded(next);
    return next;
  }, []);

  const wipe = useCallback(async () => {
    await wipeLocalData({ prefs, blobs: appBlobs, store: appStore, cancelAllReminders });
    setProfile(emptyProfile());
    setFavs(emptyFavs());
    setMarks([]);
    setAdded([]);
    setSeenEvents([]);
    setFirstRunDone(false);
  }, []);

  const branchName = useMemo(
    () => branches.find((b) => b.slug === profile.branchSlug)?.name ?? "",
    [branches, profile.branchSlug],
  );

  const value = useMemo<AppValue>(
    () => ({ ready, firstRunDone, profile, branches, branchName, saveProfile, finishFirstRun, favs, toggleFav, marks, markRead, seenEvents, markEventsSeen, added, toggleAdded, wipe }),
    [ready, firstRunDone, profile, branches, branchName, saveProfile, finishFirstRun, favs, toggleFav, marks, markRead, seenEvents, markEventsSeen, added, toggleAdded, wipe],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp outside AppProvider");
  return value;
}
