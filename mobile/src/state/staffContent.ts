// Staff lists and the branch being managed (docs/design/STAFF-APP.md, T28).
import { router, useFocusEffect, useNavigation, usePreventRemove } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { loadProblem, manageableBranches, pageOf } from "../lib/staffContent.js";
import { useStaff } from "./staff";

// youtube_linked: the branch's YouTube channel is set, so its videos arrive as sermons by themselves.
export type StaffBranch = { slug: string; name: string; youtube_linked?: boolean };
export type StaffNotice = {
  id: number; title: string; body: string; starts_on: string; ends_on: string | null; is_pinned: boolean;
  // Sent to members' phones (T35), and what happened to that message.
  send_to_phones?: boolean; phones?: { state: string; count: number; at: string | null } | null;
};
export type StaffPhoto = { id: number; url: string; thumb: string };
export type StaffSermon = {
  id: number; title: string; series: string; reference_verse: string; description: string; preached_at: string;
  video_id: string; duration: string; is_live: boolean; is_hidden: boolean;
};
export type StaffMessage = {
  id: number; minister: number; minister_name: string; title: string; message: string; reference_verse: string; verse_text: string;
  date: string; status: "pending_review" | "published" | "rejected"; ai_generated: boolean; source_titles: string[];
};
export type StaffMinister = { id: number; name: string };
export type StaffEvent = {
  id: number; title: string; date: string; start_time: string; end_time: string; location: string; details: string; photos: StaffPhoto[];
};

// The branches this person manages, and the one chosen (from the address, else their own).
export function useStaffBranch(wanted?: string) {
  const { me } = useStaff();
  const branches = manageableBranches(me) as StaffBranch[];
  const branch = branches.find((b) => b.slug === wanted) ?? branches[0] ?? null;
  return { branches, branch };
}

type ListState<Row> = { rows: Row[]; next: boolean; page: number; loading: boolean; problem: string | null; signedOut: boolean };

// A staff list, fetched each time its page comes into view, so edits show at once.
export function useStaffList<Row>(path: string | null) {
  const { request } = useStaff();
  const [state, setState] = useState<ListState<Row>>({ rows: [], next: false, page: 0, loading: true, problem: null, signedOut: false });
  const latest = useRef(0);

  const load = useCallback(async (page = 1) => {
    if (!path) return;
    const ticket = ++latest.current;
    setState((s) => ({ ...s, loading: true }));
    const { status, data } = await request(`${path}${path.includes("?") ? "&" : "?"}page=${page}`);
    if (ticket !== latest.current) return;
    if (status === 200) {
      const { results, next } = pageOf(data);
      setState((s) => ({
        rows: page === 1 ? (results as Row[]) : [...s.rows, ...(results as Row[])],
        next, page, loading: false, problem: null, signedOut: false,
      }));
      return;
    }
    const problem = loadProblem(status);
    setState((s) => ({ ...s, loading: false, problem: problem.message, signedOut: problem.signedOut }));
  }, [path, request]);

  useFocusEffect(
    useCallback(() => {
      void load(1);
    }, [load]),
  );

  return {
    ...state,
    refresh: () => load(1),
    more: () => load(state.page + 1),
  };
}

// Asks before leaving a form with unsaved changes. Phones only: the web preview has no
// dialog buttons, and the guard would trap it.
export function useLeaveGuard(dirty: boolean) {
  const navigation = useNavigation();
  usePreventRemove(dirty && Platform.OS !== "web", ({ data }) => {
    Alert.alert("Leave without saving?", "Your changes on this page will be lost.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}

// After saving: back to the list the form was opened from, or to the list itself when the
// form was the first page (opened from a link, or after the app restarted).
export function backToList(list: "notices" | "events" | "sermons" | "messages", branch: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: `/staff/${list}`, params: { branch } });
}
