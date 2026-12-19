// Staff: the shared workspace (T40). What needs this person now (this week's meetings, replies
// owed, work due, work to check, documents not yet opened) and their notifications, from the same
// addresses as the website's dashboard.
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { SITE_URL } from "../../lib/staff.js";
import {
  ATTENTION_PATH, NOTIFICATIONS_PATH, attentionRows, meetingTag, meetingWhen, meetingWhere, notificationPath, whenAgo,
  workspaceProblem, workspaceRoute,
} from "../../lib/workspace.js";
import { openPage } from "../../platform/links";
import { useStaff } from "../../state/staff";
import { SectionHead } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Group, Row } from "../../ui/Group";
import { CalendarCheck, FileText, ListChecks, Checks } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { NotInWorkspace, Tag, useWorkspaceItem } from "../../ui/WorkspaceParts";

export type MeetingSummary = {
  id: number; title: string; place_title: string; starts_at: string; ends_at: string | null; venue: string;
  online_link: string; status: string; my_response: string | null; attendee_count: number | null; has_started: boolean;
  repeats?: string | null;
};
type Attention = {
  meetings: MeetingSummary[]; answer_needed: number; deliverables: unknown[]; to_review: number; unread_documents: number;
};
type Note = { id: number; kind: string; text: string; link: string; created_at: string; read: boolean };
type Notes = { unread: number; results: Note[] };

const ROUTES: Record<string, string> = {
  meetings: "/staff/meetings", work: "/staff/work", review: "/staff/work?tab=review", documents: "/staff/documents",
};

export default function StaffWorkspace() {
  const staff = useStaff();
  const { c } = useTheme();
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const attention = useWorkspaceItem<Attention>(member ? ATTENTION_PATH : null);
  const notes = useWorkspaceItem<Notes>(member ? NOTIFICATIONS_PATH : null);
  const [busy, setBusy] = useState(false);
  const icons = {
    meetings: <CalendarCheck size={22} color={c.ink2} weight="duotone" />,
    work: <ListChecks size={22} color={c.ink2} weight="duotone" />,
    review: <Checks size={22} color={c.ink2} weight="duotone" />,
    documents: <FileText size={22} color={c.ink2} weight="duotone" />,
  };

  const refresh = () => Promise.all([attention.load(), notes.load()]);

  // Opening a notification marks it read, then opens its page: here for the workspace,
  // on the website for the rest.
  const open = async (note: Note) => {
    if (!note.read) {
      void staff.request(notificationPath(note.id), { method: "POST", body: {} });
      notes.replace((now) => now && {
        unread: Math.max(0, now.unread - 1),
        results: now.results.map((n) => (n.id === note.id ? { ...n, read: true } : n)),
      });
    }
    const route = workspaceRoute(note.link);
    if (route) router.push(route as never);
    else if (note.link.startsWith("/dashboard")) void openPage(`${SITE_URL}${note.link}`);
  };

  const readAll = async () => {
    setBusy(true);
    const { status, data } = await staff.request(notificationPath(), { method: "POST", body: {} });
    setBusy(false);
    if (status === 200) notes.replace((now) => now && { unread: 0, results: now.results.map((n) => ({ ...n, read: true })) });
    else notes.setProblem(workspaceProblem(status, data));
  };

  if (staff.status !== "signed-in") return <Screen title="Workspace" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Workspace" back><NotInWorkspace /></Screen>;

  const a = attention.item;
  const n = notes.item;
  return (
    <Screen title="Workspace" eyebrow="Staff" back onRefresh={refresh}>
      {attention.problem ? <View style={styles.pad}><Problem text={attention.problem} /></View> : null}

      <View style={styles.pad}>
        <Group>
          {attentionRows(a).map((row) => (
            <Row
              key={row.key}
              icon={icons[row.key as keyof typeof icons]}
              title={row.title}
              detail={a ? row.detail : undefined}
              value={row.count ? String(row.count) : undefined}
              onPress={() => router.push(ROUTES[row.key] as never)}
            />
          ))}
        </Group>
      </View>

      {a?.meetings?.length ? (
        <View style={styles.block}>
          <SectionHead title="This week" />
          <View style={styles.cards}>
            {a.meetings.map((m) => {
              const tag = meetingTag(m);
              return (
                <Card
                  key={m.id}
                  style={styles.item}
                  onPress={() => router.push({ pathname: "/staff/meeting", params: { id: String(m.id) } })}
                  accessibilityLabel={`${m.title}, ${meetingWhen(m)}${tag ? `, ${tag.text}` : ""}. Open`}
                >
                  {tag ? <Tag text={tag.text} tone={tag.tone} /> : null}
                  <T v="title2">{m.title}</T>
                  <T v="footnote" color="ink2">{[meetingWhen(m), meetingWhere(m)].filter(Boolean).join(". ")}</T>
                </Card>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={styles.block}>
        <SectionHead
          title={n?.unread ? `Notifications, ${n.unread} new` : "Notifications"}
          action={n?.unread ? "Mark all as read" : undefined}
          onAction={busy ? undefined : () => void readAll()}
        />
        {notes.problem ? <View style={styles.space}><Problem text={notes.problem} /></View> : null}
        {n?.results?.length ? (
          <Group>
            {n.results.slice(0, 30).map((note) => (
              <Row
                key={note.id}
                icon={<View style={[styles.unread, { backgroundColor: note.read ? "transparent" : c.tint }]} />}
                title={note.text}
                detail={whenAgo(note.created_at)}
                onPress={note.link ? () => void open(note) : undefined}
              />
            ))}
          </Group>
        ) : n ? (
          <T v="callout" color="ink2">Nothing yet. Invitations, work given to you and shared documents show here.</T>
        ) : null}
      </View>

      <View style={styles.pad}>
        <Button label="Open the dashboard" kind="quiet" small onPress={() => void openPage(`${SITE_URL}/dashboard`)} />
        <T v="footnote" color="ink2" center>Planning meetings and adding documents are on the website's dashboard.</T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16, gap: 10 },
  block: { paddingHorizontal: 16, marginBottom: 16 },
  cards: { gap: 12 },
  space: { marginBottom: 10 },
  item: { padding: 18, gap: 6 },
  unread: { width: 9, height: 9, borderRadius: 5 },
});
