// Staff: write a daily message, or check one (the AI's drafts too) and publish it.
// Saved through the dashboard's own address, so the website sees it at once.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { pageOf, sameForm, saveProblem, shortDate } from "../../lib/staffContent.js";
import {
  MESSAGE_TEXT_MAX, MESSAGE_TITLE_MAX, VERSE_MAX, VERSE_TEXT_MAX, emptyMessage, messageActions, messageErrors, messageForm,
  messagePayload, messagesPath, ministersPath, zambiaToday,
} from "../../lib/staffWords.js";
import { haptic } from "../../platform/haptics";
import { pickDate } from "../../platform/pickers";
import { useStaff } from "../../state/staff";
import { backToList, useLeaveGuard, useStaffBranch, type StaffMessage, type StaffMinister } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Field } from "../../ui/Field";
import { Group, Row } from "../../ui/Group";
import { CalendarDots, Check, Sparkle } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NoBranch, NotSignedIn, PickField, Problem, RemoveRow } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Form = ReturnType<typeof emptyMessage>;
type Status = StaffMessage["status"];

export default function StaffMessageForm() {
  const params = useLocalSearchParams<{ branch?: string; id?: string }>();
  const staff = useStaff();
  const { branch } = useStaffBranch(params.branch);
  const { c } = useTheme();
  const id = params.id ? Number(params.id) : null;
  const adding = !id;
  const today = zambiaToday();
  const [ministers, setMinisters] = useState<StaffMinister[] | null>(null);
  const [original, setOriginal] = useState<Form | null>(null);
  const [form, setForm] = useState<Form>(emptyMessage(today));
  const [status, setStatus] = useState<Status>("pending_review");
  const [drafted, setDrafted] = useState<{ ai: boolean; sources: string[] }>({ ai: false, sources: [] });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"" | Status | "remove">("");
  const [problem, setProblem] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const signedIn = staff.status === "signed-in";
  const { request } = staff;

  // Who a message can be from, and the message itself when there is one.
  useEffect(() => {
    if (!branch || !signedIn) return;
    let current = true;
    void (async () => {
      const [people, saved] = await Promise.all([
        request(ministersPath(branch.slug)),
        id ? request(messagesPath(branch.slug, id)) : Promise.resolve(null),
      ]);
      if (!current) return;
      if (people.status !== 200) {
        setProblem(saveProblem(people.status, people.data).message);
        return;
      }
      const list = pageOf(people.data).results as StaffMinister[];
      setMinisters(list);
      if (saved) {
        if (saved.status !== 200) {
          setProblem(saveProblem(saved.status, saved.data).message);
          return;
        }
        const message = saved.data as StaffMessage;
        const loaded = messageForm(message);
        setOriginal(loaded);
        setForm(loaded);
        setStatus(message.status);
        setDrafted({ ai: Boolean(message.ai_generated), sources: message.source_titles ?? [] });
      } else {
        const fresh = emptyMessage(today, list[0]?.id);
        setOriginal(fresh);
        setForm(fresh);
      }
    })();
    return () => {
      current = false;
    };
  }, [id, branch, signedIn, request, today]);

  const dirty = Boolean(original) && !sameForm(form, original as Form) && busy === "";
  useLeaveGuard(dirty);

  const errors = { ...(tried ? messageErrors(form) : {}), ...serverFields } as Record<string, string>;
  const set = (patch: Partial<Form>) => {
    setForm((now) => ({ ...now, ...patch }));
    setServerFields({});
  };

  const act = async (next: Status) => {
    if (!branch) return;
    setTried(true);
    setProblem(null);
    if (Object.keys(messageErrors(form)).length) {
      haptic.warn();
      return;
    }
    setBusy(next);
    const { status: answer, data } = await request(messagesPath(branch.slug, id ?? undefined), {
      method: id ? "PATCH" : "POST",
      body: messagePayload(form, next),
    });
    if (answer === 200 || answer === 201) {
      haptic.success();
      setOriginal(form);
      setBusy("");
      backToList("messages", branch.slug);
      return;
    }
    const why = saveProblem(answer, data);
    haptic.warn();
    setServerFields(why.fields);
    setProblem(why.message);
    setBusy("");
  };

  const remove = async () => {
    if (!branch || !id) return;
    setBusy("remove");
    setProblem(null);
    const { status: answer, data } = await request(messagesPath(branch.slug, id), { method: "DELETE" });
    if (answer === 204 || answer === 404) {
      haptic.success();
      setBusy("");
      backToList("messages", branch.slug);
      return;
    }
    setProblem(saveProblem(answer, data).message);
    setBusy("");
  };

  const title = adding ? "New daily message" : status === "published" ? "Daily message" : "Check the message";
  if (!signedIn) return <Screen title={title} back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title={title} back><NoBranch /></Screen>;
  if (ministers && ministers.length === 0) {
    return (
      <Screen title={title} eyebrow={shortName(branch.name)} back>
        <Empty
          title="Add a minister first"
          text="A daily message comes from one of your branch's ministers. Add them on the website's dashboard, under Ministers, then write messages here."
        />
      </Screen>
    );
  }
  const ready = Boolean(original) && ministers !== null;
  const actions = messageActions(status, adding);
  const chosen = ministers?.find((m) => String(m.id) === form.minister);

  return (
    <Screen title={title} eyebrow={shortName(branch.name)} back>
      {drafted.ai && status === "pending_review" ? (
        <View style={styles.pad}>
          <View style={[styles.note, { backgroundColor: c.sunken }]}>
            <Sparkle size={18} color={c.tint} weight="fill" />
            <T v="footnote" color="ink" style={styles.flex}>
              {drafted.sources.length
                ? `The AI drafted this from ${drafted.sources.join(", ")}. Read it through and change anything before publishing.`
                : "The AI drafted this. Read it through and change anything before publishing."}
            </T>
          </View>
        </View>
      ) : null}

      {ministers && ministers.length > 1 ? (
        <View style={styles.pad}>
          <Group title="From" footer={errors.minister}>
            {ministers.map((m) => (
              <Row
                key={m.id}
                title={m.name}
                chevron={false}
                onPress={ready ? () => set({ minister: String(m.id) }) : undefined}
                right={String(m.id) === form.minister ? <Check size={18} color={c.tint} weight="bold" /> : undefined}
              />
            ))}
          </Group>
        </View>
      ) : chosen ? (
        <View style={styles.pad}>
          <Group>
            <Row title="From" value={chosen.name} chevron={false} />
          </Group>
        </View>
      ) : null}

      <View style={styles.pad}>
        <PickField
          label="Day"
          value={shortDate(form.date)}
          placeholder="Choose a day"
          icon={<CalendarDots size={18} color={c.ink2} />}
          error={errors.date}
          onPress={() => void pickDate(form.date).then((day) => day && set({ date: day }))}
        />
        <Field
          label="Title"
          value={form.title}
          onChangeText={(value) => set({ title: value })}
          placeholder="Be still"
          maxLength={MESSAGE_TITLE_MAX}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.title}
        />
        <Field
          label="Bible verse"
          value={form.reference_verse}
          onChangeText={(reference_verse) => set({ reference_verse })}
          placeholder="Psalm 46:10"
          maxLength={VERSE_MAX}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.reference_verse}
        />
        <Field
          label="The verse itself"
          value={form.verse_text}
          onChangeText={(verse_text) => set({ verse_text })}
          placeholder="Be still, and know that I am God."
          maxLength={VERSE_TEXT_MAX}
          multiline
          textAlignVertical="top"
          style={styles.verse}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.verse_text}
          hint="Shown above the message. Leave it empty to show your branch page's usual verse."
        />
        <Field
          label="Message"
          value={form.message}
          onChangeText={(message) => set({ message })}
          placeholder="Write the message for the day."
          maxLength={MESSAGE_TEXT_MAX}
          multiline
          textAlignVertical="top"
          style={styles.long}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.message}
          hint="Leave a blank line between paragraphs."
        />
      </View>

      <View style={styles.pad}>
        <Problem text={problem} />
        <Button
          label={actions.primary.label}
          onPress={() => void act(actions.primary.status as Status)}
          busy={busy === actions.primary.status}
          disabled={!ready || busy !== "" || (status === "published" && !dirty)}
        />
        <Button
          label={actions.secondary.label}
          kind="secondary"
          onPress={() => void act(actions.secondary.status as Status)}
          busy={busy === actions.secondary.status}
          disabled={!ready || busy !== "" || (!adding && status === "pending_review" && !dirty)}
        />
        {"turnDown" in actions && actions.turnDown ? (
          <Button label="Turn this draft down" kind="quiet" onPress={() => void act("rejected")} busy={busy === "rejected"} disabled={!ready || busy !== ""} />
        ) : null}
        <T v="footnote" color="ink2" center>
          {status === "published"
            ? "Members see a published message on your branch's page and in the app from its day."
            : "Only published messages show on your branch's page and in the app."}
        </T>
      </View>
      {id && ready ? (
        <View style={styles.pad}>
          <RemoveRow what="message" onRemove={() => void remove()} busy={busy === "remove"} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 8, gap: 16 },
  flex: { flex: 1 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  verse: { minHeight: 90 },
  long: { minHeight: 220 },
});
