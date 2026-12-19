// Staff: one meeting (T40). When and where, answering Attending or Sending apologies, the agenda,
// what people are bringing, its documents and who's invited. Organisers change it on the
// website's dashboard. A meeting that repeats (T43) says how, links to the next one and can take
// the same answer for the rest.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { SITE_URL } from "../../lib/staff.js";
import {
  APOLOGIES, ATTENDING, afterIt, answerBody, attendeeCounts, documentKind, joinLink, mayRespond, meetingTag, meetingWhen,
  meetingWhere, meetingsPath, responseLabel, seriesLine, workTag, workspaceProblem,
} from "../../lib/workspace.js";
import { haptic } from "../../platform/haptics";
import { openPage } from "../../platform/links";
import { useStaff } from "../../state/staff";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Group, Row, ToggleRow } from "../../ui/Group";
import { Check, FileText, Repeat, VideoCamera } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { NotInWorkspace, Tag, useWorkspaceItem } from "../../ui/WorkspaceParts";
import type { MeetingSummary } from "./workspace";

type Person = { id: number; name: string; response: string; present: boolean | null };
export type Work = {
  id: number; title: string; notes: string; assignee: { id: number; name: string } | null; due_on: string; status: string;
  overdue: boolean; submitted_note: string; review_note: string; is_mine: boolean; document: { id: number; title: string } | null;
  meeting?: { id: number; title: string; starts_at: string; place_title: string };
};
type Meeting = MeetingSummary & {
  agenda: string; organiser: { id: number; name: string } | null; attendees: Person[]; can_manage: boolean;
  deliverables: Work[]; documents: { id: number; title: string; owner: string; file_type: string }[];
  series: { id: number; words: string; number: number; total: number; following: number;
    next: { id: number; starts_at: string; ends_at: string | null } | null } | null;
};

export default function StaffMeeting() {
  const params = useLocalSearchParams<{ id?: string }>();
  const staff = useStaff();
  const { c } = useTheme();
  const id = params.id && /^\d{1,10}$/.test(params.id) ? params.id : null;
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const { item: meeting, problem, load, replace, setProblem } = useWorkspaceItem<Meeting>(member && id ? meetingsPath(id) : null);
  const [busy, setBusy] = useState<string>("");
  const [forTheRest, setForTheRest] = useState(false);

  const respond = async (response: string) => {
    if (!meeting || busy) return;
    setBusy(response);
    const { status, data } = await staff.request(meetingsPath(meeting.id, "respond"), {
      method: "POST", body: answerBody(response, meeting, forTheRest),
    });
    setBusy("");
    if (status === 200) {
      haptic.success();
      replace(data as Meeting);
      setProblem(null);
    } else {
      haptic.warn();
      setProblem(workspaceProblem(status, data));
    }
  };

  if (staff.status !== "signed-in") return <Screen title="Meeting" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Meeting" back><NotInWorkspace /></Screen>;
  if (!id) return <Screen title="Meeting" back><View style={styles.pad}><Problem text="This meeting couldn't be found." /></View></Screen>;
  if (!meeting) {
    return (
      <Screen title="Meeting" eyebrow="Workspace" back onRefresh={load}>
        <View style={styles.pad}>{problem ? <Problem text={problem} /> : <T v="footnote" color="ink2">Loading the meeting.</T>}</View>
      </Screen>
    );
  }

  const tag = meetingTag(meeting);
  const call = meeting.status === "scheduled" ? joinLink(meeting) : "";
  const counts = attendeeCounts(meeting.attendees);
  return (
    <Screen title={meeting.title} eyebrow={meeting.place_title || "Workspace"} back onRefresh={load}>
      <View style={styles.pad}>
        <Card style={styles.card}>
          {tag ? <Tag text={tag.text} tone={tag.tone} /> : null}
          <T v="headline">{meetingWhen(meeting)}</T>
          {meetingWhere(meeting) ? <T v="callout" color="ink2">{meetingWhere(meeting)}</T> : null}
          {meeting.series ? (
            <View style={styles.repeats}>
              <Repeat size={16} color={c.ink2} weight="bold" />
              <T v="footnote" color="ink2" style={styles.flex}>{seriesLine(meeting.series)}</T>
            </View>
          ) : null}
          {meeting.organiser ? <T v="footnote" color="ink2">Called by {meeting.organiser.name}.</T> : null}
        </Card>
        {meeting.series?.next ? (
          <Group>
            <Row
              title="Next meeting"
              detail={meetingWhen(meeting.series.next)}
              onPress={() => router.push({ pathname: "/staff/meeting", params: { id: String(meeting.series?.next?.id) } })}
            />
          </Group>
        ) : null}
        {call ? (
          <Button
            label="Join the video call"
            kind="secondary"
            icon={<VideoCamera size={20} color={c.ink} weight="duotone" />}
            onPress={() => void Linking.openURL(call).catch(() => setProblem("The video call couldn't be opened on this phone."))}
          />
        ) : null}
      </View>

      {mayRespond(meeting) ? (
        <View style={styles.pad}>
          <T v="subhead" color="ink2" style={styles.label}>{meeting.my_response === "pending" ? "Will you be there?" : "Your answer"}</T>
          {meeting.series && meeting.series.following > 0 ? (
            <Group>
              <ToggleRow
                title={`Same answer for ${afterIt(meeting.series.following)}`}
                value={forTheRest}
                onChange={setForTheRest}
              />
            </Group>
          ) : null}
          <View style={styles.answers}>
            {[ATTENDING, APOLOGIES].map((answer) => {
              const chosen = meeting.my_response === answer;
              return (
                <Button
                  key={answer}
                  label={responseLabel(answer)}
                  kind={chosen ? "primary" : "secondary"}
                  icon={chosen ? <Check size={18} color={c.onPrimary} weight="bold" /> : undefined}
                  onPress={() => void respond(answer)}
                  busy={busy === answer}
                  disabled={Boolean(busy)}
                />
              );
            })}
          </View>
          <T v="footnote" color="ink2">The organiser sees your answer. You can change it until the meeting starts.</T>
        </View>
      ) : meeting.my_response && meeting.my_response !== "pending" ? (
        <View style={styles.pad}><T v="callout" color="ink2">You answered: {responseLabel(meeting.my_response)}.</T></View>
      ) : null}
      {problem ? <View style={styles.pad}><Problem text={problem} /></View> : null}

      {meeting.agenda ? (
        <View style={styles.pad}>
          <T v="subhead" color="ink2" style={styles.label}>Agenda</T>
          <Card style={styles.card}><T v="body" selectable>{meeting.agenda}</T></Card>
        </View>
      ) : null}

      {meeting.deliverables.length ? (
        <View style={styles.pad}>
          <Group title="To bring">
            {meeting.deliverables.map((work) => (
              <Row
                key={work.id}
                title={work.title}
                detail={[work.is_mine ? "You" : work.assignee?.name, workTag(work).text].filter(Boolean).join(". ")}
                onPress={work.is_mine ? () => router.push({ pathname: "/staff/work-item", params: { id: String(work.id) } }) : undefined}
              />
            ))}
          </Group>
        </View>
      ) : null}

      {meeting.documents.length ? (
        <View style={styles.pad}>
          <Group title="Documents">
            {meeting.documents.map((d) => (
              <Row
                key={d.id}
                icon={<FileText size={22} color={c.ink2} weight="duotone" />}
                title={d.title}
                detail={`${documentKind(d.file_type)}, from ${d.owner}`}
                onPress={() => router.push({ pathname: "/staff/document", params: { id: String(d.id) } })}
              />
            ))}
          </Group>
        </View>
      ) : null}

      <View style={styles.pad}>
        <Group title="Who's invited" footer={counts || undefined}>
          {meeting.attendees.map((person) => (
            <Row key={person.id} title={person.name} value={responseLabel(person.response)} />
          ))}
        </Group>
      </View>

      {meeting.can_manage ? (
        <View style={styles.pad}>
          <Button
            label="Manage on the dashboard"
            kind="quiet"
            small
            onPress={() => void openPage(`${SITE_URL}/dashboard/meetings/${meeting.id}`)}
          />
          <T v="footnote" color="ink2" center>Changing the meeting, adding work and recording who came are on the website.</T>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16, gap: 10 },
  card: { padding: 18, gap: 6 },
  label: { marginLeft: 4 },
  answers: { gap: 10 },
  repeats: { flexDirection: "row", alignItems: "center", gap: 6 },
  flex: { flex: 1 },
});
