// The staff side of the app (docs/design/STAFF-APP.md): who is signed in, signing in
// through the website, and signing out. Members never see any of it.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { createStaffClient, deviceName, OFFLINE } from "../lib/staff.js";
import { postsPath } from "../lib/socialPosts.js";
import { cancelPostReminders, syncPostReminders } from "../platform/reminders";
import { secureStore } from "../platform/secure";
import { deviceInfo, newSignIn, openSignIn } from "../platform/staffAuth";

export type StaffMe = {
  name: string;
  first_name: string;
  role: string;
  role_label: string;
  branch: { slug: string; name: string } | null;
  content_branches: { slug: string; name: string }[];
  // The branch(es) whose YouTube or Facebook this person may go live on, if any (T31).
  go_live?: { slug: string; name: string } | null;
  go_live_branches?: { slug: string; name: string }[];
  // Whose Facebook and WhatsApp posts this person looks after, and whether they approve (T33).
  post_branches?: { slug: string; name: string; may_approve: boolean }[];
  // Uses the shared workspace: meetings, work to prepare and documents (T40).
  workspace?: boolean;
};

type Status = "loading" | "signed-out" | "signing-in" | "signed-in";

type StaffValue = {
  status: Status;
  me: StaffMe | null;
  offline: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  request: ReturnType<typeof createStaffClient>["request"];
};

export const staffClient = createStaffClient({ store: secureStore });

// A return address that arrived while the app was closed (see src/app/+native-intent.tsx).
let waitingReturn: string | null = null;
const listeners = new Set<() => void>();

export function deliverReturn(url: string) {
  waitingReturn = url;
  listeners.forEach((listener) => listener());
}

// The phone reminds this person when a post they planned is due (T33). Checked each time the
// app opens, so posts planned or moved on the website are reminded too.
async function keepPostReminders(request: StaffValue["request"], me: StaffMe) {
  for (const place of me.post_branches ?? []) {
    const { status, data } = await request(postsPath(place.slug, null, "reminders"));
    if (status === 200 && Array.isArray(data)) await syncPostReminders(data, place.slug);
  }
}

const StaffContext = createContext<StaffValue | null>(null);

export function StaffProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<StaffMe | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finishing = useRef(false);

  const load = useCallback(async () => {
    if (!(await staffClient.hasSession())) {
      setStatus((now) => (now === "signing-in" ? now : "signed-out"));
      setMe(null);
      return;
    }
    const answer = await staffClient.me();
    if (answer.status === "signed-out") {
      setStatus("signed-out");
      setMe(null);
      return;
    }
    setMe((answer.me as StaffMe | null) ?? null);
    setOffline(answer.status === "offline");
    setStatus("signed-in");
    if (answer.status === "ok" && answer.me) void keepPostReminders(staffClient.request, answer.me as StaffMe);
  }, []);

  const finish = useCallback(async (url: string) => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      const result = await staffClient.finish(url, deviceName(deviceInfo()));
      if (result.ok || (await staffClient.hasSession())) {
        // A second delivery of an answer already used changes nothing.
        setError(null);
        await load();
      } else {
        setError(result.error ?? null);
        setStatus("signed-out");
      }
    } finally {
      finishing.current = false;
    }
  }, [load]);

  // A sign-in the phone interrupted (the app was closed while the website was open).
  const pickUpWaiting = useCallback(() => {
    const url = waitingReturn;
    waitingReturn = null;
    if (url) void finish(url);
  }, [finish]);

  useEffect(() => {
    void (async () => {
      await load();
      pickUpWaiting();
    })();
    listeners.add(pickUpWaiting);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void load();
    });
    return () => {
      listeners.delete(pickUpWaiting);
      sub.remove();
    };
  }, [load, pickUpWaiting]);

  const signIn = useCallback(async () => {
    setError(null);
    setStatus("signing-in");
    try {
      const attempt = await newSignIn();
      await staffClient.begin(attempt);
      const url = await openSignIn(attempt.url);
      if (url) {
        await finish(url);
      } else if (!waitingReturn && !finishing.current) {
        await staffClient.cancel();
        setStatus("signed-out");
      }
    } catch {
      setError(OFFLINE);
      setStatus("signed-out");
    }
  }, [finish]);

  const signOut = useCallback(async () => {
    await staffClient.signOut();
    await cancelPostReminders();
    setMe(null);
    setError(null);
    setStatus("signed-out");
  }, []);

  const value = useMemo(
    () => ({ status, me, offline, error, signIn, signOut, request: staffClient.request }),
    [status, me, offline, error, signIn, signOut],
  );
  return <StaffContext.Provider value={value}>{children}</StaffContext.Provider>;
}

export function useStaff() {
  const value = useContext(StaffContext);
  if (!value) throw new Error("useStaff needs a StaffProvider");
  return value;
}
