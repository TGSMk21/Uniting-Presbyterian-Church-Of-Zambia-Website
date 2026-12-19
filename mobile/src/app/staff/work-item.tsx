// Staff: one piece of work for a meeting (T40). The person preparing it hands it in with a note
// and, if they like, one of their documents; the meeting's organiser accepts it or sends it back
// with a note saying what to change.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { pageOf } from "../../lib/staffContent.js";
import {
  NOTE_MAX, documentsListPath, handInBody, isOpen, reviewBody, workFor, workPath, workTag, workspaceProblem,
} from "../../lib/workspace.js";
import { haptic } from "../../platform/haptics";
import { useStaff } from "../../state/staff";
import { useLeaveGuard } from "../../state/staffContent";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Field } from "../../ui/Field";
import { Group, Row } from "../../ui/Group";
import { ArrowUUpLeft, CheckCircle, FileText, PaperPlaneTilt } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NotSignedIn, PickField, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { NotInWorkspace, Tag, useWorkspaceItem } from "../../ui/WorkspaceParts";
import type { Work } from "./meeting";

type Doc = { id: number; title: string };

export default function StaffWorkItem() {
  const params = useLocalSearchParams<{ id?: string; review?: string }>();
  const staff = useStaff();
  const { c } = useTheme();
  const id = params.id && /^\d{1,10}$/.test(params.id) ? params.id : null;
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const { item: work, problem, load, replace, setProblem } = useWorkspaceItem<Work>(member && id ? workPath(id) : null);
  const [note, setNote] = useState("");
  const [doc, setDoc] = useState<Doc | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const [busy, setBusy] = useState("");
  useLeaveGuard(Boolean(note.trim()) && !busy);

  const step = async (action: "submit" | "review", body: object, label: string) => {
    if (!work) return;
    setBusy(label);
    const { status, data } = await staff.request(workPath(work.id, action), { method: "POST", body });
    setBusy("");
    if (status === 200) {
      haptic.success();
      replace(data as Work);
      setProblem(null);
      setNote("");
      setSendingBack(false);
    } else {
      haptic.warn();
      setProblem(workspaceProblem(status, data));
    }
  };

  // This person's own documents, to hand one in with the work.
  const choose = async () => {
    setChoosing((now) => !now);
    if (docs) return;
    const { status, data } = await staff.request(documentsListPath("mine"));
    if (status === 200) setDocs(pageOf(data).results as Doc[]);
    else setProblem(workspaceProblem(status, data));
  };

  if (staff.status !== "signed-in") return <Screen title="Work" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Work" back><NotInWorkspace /></Screen>;
  if (!id) return <Screen title="Work" back><View style={styles.pad}><Problem text="This couldn't be found." /></View></Screen>;
  if (!work) {
    return (
      <Screen title="Work" eyebrow="Workspace" back onRefresh={load}>
        <View style={styles.pad}>{problem ? <Problem text={problem} /> : <T v="footnote" color="ink2">Loading.</T>}</View>
      </Screen>
    );
  }

  const tag = workTag(work);
  const handingIn = work.is_mine && isOpen(work);
  const checking = params.review === "1" && !work.is_mine && work.status === "submitted";
  return (
    <Screen title={work.title} eyebrow="Work to prepare" back onRefresh={load}>
      <View style={styles.pad}>
        <Card style={styles.card}>
          <Tag text={tag.text} tone={tag.tone} />
          {!work.is_mine && work.assignee ? <T v="callout">Prepared by {work.assignee.name}.</T> : null}
          {work.notes ? <T v="body" selectable>{work.notes}</T> : null}
        </Card>
        {work.meeting ? (
          <Group>
            <Row
              title={work.meeting.title}
              detail={workFor(work).replace(`For ${work.meeting.title}, `, "")}
              onPress={() => router.push({ pathname: "/staff/meeting", params: { id: String(work.meeting?.id) } })}
            />
          </Group>
        ) : null}
        {work.status === "changes" && work.review_note ? (
          <Card style={styles.card}>
            <T v="subhead" color="red">Sent back for changes</T>
            <T v="callout" selectable>{work.review_note}</T>
          </Card>
        ) : null}
        {work.status === "accepted" && work.review_note ? (
          <Card style={styles.card}>
            <T v="subhead" color="success">Accepted</T>
            <T v="callout" selectable>{work.review_note}</T>
          </Card>
        ) : null}
      </View>

      {work.status === "submitted" || work.status === "accepted" ? (
        <View style={styles.pad}>
          <Group title="Handed in">
            {work.submitted_note ? <Row title={work.submitted_note} /> : null}
            {work.document ? (
              <Row
                icon={<FileText size={22} color={c.ink2} weight="duotone" />}
                title={work.document.title}
                onPress={() => router.push({ pathname: "/staff/document", params: { id: String(work.document?.id) } })}
              />
            ) : null}
            {!work.submitted_note && !work.document ? <Row title="Handed in without a note." /> : null}
          </Group>
        </View>
      ) : null}

      {handingIn ? (
        <View style={styles.pad}>
          <Field
            label="A note for the organiser"
            hint="Optional"
            value={note}
            onChangeText={setNote}
            maxLength={NOTE_MAX}
            multiline
            textAlignVertical="top"
            style={styles.note}
            autoCapitalize="sentences"
          />
          <PickField
            label="Document"
            value={doc?.title ?? ""}
            placeholder="Choose one of your documents"
            onPress={() => void choose()}
            onClear={() => setDoc(null)}
            icon={<FileText size={18} color={c.ink2} />}
          />
          {choosing ? (
            docs?.length ? (
              <Group footer="To hand in a new file, add it under Documents on the dashboard first.">
                {docs.map((d) => (
                  <Row
                    key={d.id}
                    title={d.title}
                    chevron={false}
                    right={doc?.id === d.id ? <CheckCircle size={20} color={c.tint} weight="fill" /> : undefined}
                    onPress={() => {
                      setDoc(d);
                      setChoosing(false);
                    }}
                  />
                ))}
              </Group>
            ) : docs ? (
              <T v="footnote" color="ink2">You haven't added any documents yet. Add one under Documents on the dashboard, then come back.</T>
            ) : (
              <T v="footnote" color="ink2">Loading your documents.</T>
            )
          ) : null}
          <Button
            label="Hand it in"
            icon={<PaperPlaneTilt size={20} color={c.onPrimary} weight="bold" />}
            onPress={() => void step("submit", handInBody(note, doc?.id), "submit")}
            busy={busy === "submit"}
            disabled={Boolean(busy)}
          />
          <T v="footnote" color="ink2" center>The organiser is told, and accepts it or sends it back.</T>
        </View>
      ) : null}

      {checking ? (
        <View style={styles.pad}>
          <Button
            label="Accept"
            icon={<CheckCircle size={20} color={c.onPrimary} weight="bold" />}
            onPress={() => void step("review", reviewBody("accept", ""), "accept")}
            busy={busy === "accept"}
            disabled={Boolean(busy)}
          />
          {sendingBack ? (
            <>
              <Field
                label="What needs changing?"
                value={note}
                onChangeText={setNote}
                maxLength={NOTE_MAX}
                multiline
                textAlignVertical="top"
                style={styles.note}
                autoCapitalize="sentences"
                autoFocus
              />
              <Button
                label="Send back with this note"
                kind="secondary"
                onPress={() => void step("review", reviewBody("changes", note), "changes")}
                busy={busy === "changes"}
                disabled={Boolean(busy) || !note.trim()}
              />
              <Button label="Cancel" kind="quiet" small onPress={() => setSendingBack(false)} />
            </>
          ) : (
            <Button label="Send back" kind="secondary" icon={<ArrowUUpLeft size={18} color={c.ink} />} onPress={() => setSendingBack(true)} disabled={Boolean(busy)} />
          )}
        </View>
      ) : null}
      {problem ? <View style={styles.pad}><Problem text={problem} /></View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16, gap: 10 },
  card: { padding: 18, gap: 6 },
  note: { minHeight: 96 },
});
