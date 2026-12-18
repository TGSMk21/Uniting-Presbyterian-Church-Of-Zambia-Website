// Messages from the church's server (T35): what this member turned on, whether this phone can
// receive them, and keeping the server told. The phone's permission is asked for once, as soon as
// the member has chosen their branch, and every switch follows the answer. Staff signed in on the
// app are registered too, so what needs them reaches them. See docs/tasks/T35-push-notifications.md.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { API_BASE } from "../lib/api.js";
import { answeredChoice, cleanChoice, emptyChoice, needsSending, PUSH_KEY, PUSH_SENT_KEY, registration, shouldAsk, SWITCHES } from "../lib/push.js";
import { readJSON, removeKey, writeJSON } from "../lib/storage.js";
import { prefs } from "../platform/prefs";
import { onPushTokenChanged, pushToken, setUpPushChannels } from "../platform/push";
import { askForReminders, reminderStatus, type ReminderStatus } from "../platform/reminders";
import { useApp } from "./app";
import { useStaff } from "./staff";

type Choice = ReturnType<typeof emptyChoice>;
export type PushSwitch = "live" | "daily" | "events" | "notices";

type PushValue = {
  // Whether this phone can receive messages at all (a token from Firebase); null while checking.
  available: boolean | null;
  permission: ReminderStatus;
  choice: Choice;
  failed: boolean;
  setSwitch: (name: PushSwitch, on: boolean) => Promise<void>;
  forget: () => Promise<void>;
};

const PushContext = createContext<PushValue | null>(null);

async function post(path: string, body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return res.status;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

export function PushProvider({ children }: { children: ReactNode }) {
  const { ready, firstRunDone, profile } = useApp();
  const staff = useStaff();
  const [choice, setChoice] = useState<Choice>(emptyChoice());
  const [loaded, setLoaded] = useState(false);
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [permission, setPermission] = useState<ReminderStatus>("prompt");
  const [failed, setFailed] = useState(false);
  const choiceRef = useRef(choice);
  const { status: staffStatus, request: staffRequest } = staff;
  const signedIn = staffStatus === "signed-in";

  useEffect(() => {
    void setUpPushChannels();
    void (async () => {
      const saved = cleanChoice(await readJSON(prefs, PUSH_KEY, null));
      choiceRef.current = saved;
      setChoice(saved);
      setLoaded(true);
    })();
    void pushToken().then(setToken);
    void reminderStatus().then(setPermission);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void reminderStatus().then(setPermission);
    });
    const stopToken = onPushTokenChanged(setToken);
    return () => {
      sub.remove();
      stopToken();
    };
  }, []);

  // Keeps the server told: when something changes, and once a day.
  useEffect(() => {
    if (!ready || !loaded || !token || staffStatus === "loading" || staffStatus === "signing-in") return;
    let gone = false;
    void (async () => {
      const next = registration({ token, branch: profile.branchSlug, choice, staff: signedIn });
      const last = await readJSON(prefs, PUSH_SENT_KEY, null);
      if (!needsSending(last, next)) return;
      const body: Record<string, unknown> = { token: next.token, branch: next.branch };
      for (const name of SWITCHES) body[name] = next[name as PushSwitch];
      const status = signedIn
        ? (await staffRequest("/app/devices/", { method: "POST", body })).status
        : await post("/app/devices/", body);
      if (gone) return;
      if (status === 200) {
        await writeJSON(prefs, PUSH_SENT_KEY, { ...next, at: Date.now() });
        setFailed(false);
      } else {
        setFailed(true);
      }
    })();
    return () => {
      gone = true;
    };
  }, [ready, loaded, token, profile.branchSlug, choice, signedIn, staffStatus, staffRequest]);

  const save = useCallback(async (next: Choice) => {
    choiceRef.current = next;
    setChoice(next);
    await writeJSON(prefs, PUSH_KEY, next);
  }, []);

  // The question at the start, once: right after the member chooses their branch, and on the
  // first open of an app that had no messages before. Allowed, every switch is on.
  const asking = useRef(false);
  useEffect(() => {
    if (!ready || !firstRunDone || !loaded || asking.current) return;
    if (!shouldAsk({ choice: choiceRef.current, available: Boolean(token), branch: profile.branchSlug })) return;
    asking.current = true;
    void (async () => {
      const status = await askForReminders();
      setPermission(status);
      // A phone that can't answer (no notifications at all) is asked again next time.
      if (status !== "unavailable") await save(answeredChoice(status === "granted"));
      asking.current = false;
    })();
  }, [ready, firstRunDone, loaded, token, profile.branchSlug, save]);

  // A switch turned on asks for the phone's permission if it isn't allowed; refused, it stays off.
  const setSwitch = useCallback(async (name: PushSwitch, on: boolean) => {
    if (on) {
      const status = await askForReminders();
      setPermission(status);
      if (status !== "granted") return;
    }
    await save({ ...choiceRef.current, [name]: on, asked: true });
  }, [save]);

  // "Delete my information": the server forgets this phone before the phone forgets it.
  const forget = useCallback(async () => {
    if (token) await post("/app/devices/forget/", { token });
    await removeKey(prefs, PUSH_SENT_KEY).catch(() => {});
    const empty = emptyChoice();
    choiceRef.current = empty;
    setChoice(empty);
  }, [token]);

  const value = useMemo<PushValue>(
    () => ({
      available: token === undefined ? null : Boolean(token),
      permission, choice, failed, setSwitch, forget,
    }),
    [token, permission, choice, failed, setSwitch, forget],
  );
  return <PushContext.Provider value={value}>{children}</PushContext.Provider>;
}

export function usePush() {
  const value = useContext(PushContext);
  if (!value) throw new Error("usePush needs a PushProvider");
  return value;
}
