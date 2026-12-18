// Staff: write a notice, or change or remove one. Saved through the dashboard's own
// address, so the website and the change history see it at once.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { todayIso } from "../../lib/events.js";
import {
  NOTICE_BODY_MAX, NOTICE_TITLE_MAX, emptyNotice, noticeErrors, noticeForm, noticePayload, noticesPath, phonesLine, sameForm, saveProblem,
  shortDate,
} from "../../lib/staffContent.js";
import { haptic } from "../../platform/haptics";
import { pickDate } from "../../platform/pickers";
import { useStaff } from "../../state/staff";
import { backToList, useLeaveGuard, useStaffBranch, type StaffNotice } from "../../state/staffContent";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Field } from "../../ui/Field";
import { Group, ToggleRow } from "../../ui/Group";
import { CalendarDots } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NoBranch, NotSignedIn, PickField, Problem, RemoveRow } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Form = ReturnType<typeof emptyNotice>;

export default function StaffNoticeForm() {
  const params = useLocalSearchParams<{ branch?: string; id?: string }>();
  const staff = useStaff();
  const { branch } = useStaffBranch(params.branch);
  const { c } = useTheme();
  const id = params.id ? Number(params.id) : null;
  const [original, setOriginal] = useState<Form | null>(id ? null : emptyNotice(todayIso()));
  const [form, setForm] = useState<Form>(emptyNotice(todayIso()));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "remove">("");
  const [problem, setProblem] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const [phones, setPhones] = useState("");
  const signedIn = staff.status === "signed-in";
  const { request } = staff;

  useEffect(() => {
    if (!id || !branch || !signedIn) return;
    let live = true;
    void request(noticesPath(branch.slug, id)).then(({ status, data }) => {
      if (!live) return;
      if (status === 200) {
        const loaded = noticeForm(data as StaffNotice);
        setOriginal(loaded);
        setForm(loaded);
        setPhones(phonesLine((data as StaffNotice).phones));
      } else {
        setProblem(saveProblem(status, data).message);
      }
    });
    return () => {
      live = false;
    };
  }, [id, branch, signedIn, request]);

  const dirty = Boolean(original) && !sameForm(form, original as Form) && busy === "";
  useLeaveGuard(dirty);

  const errors = { ...(tried ? noticeErrors(form) : {}), ...serverFields } as Record<string, string>;
  const set = (patch: Partial<Form>) => {
    setForm((now) => ({ ...now, ...patch }));
    setServerFields({});
  };

  const save = async () => {
    if (!branch) return;
    setTried(true);
    setProblem(null);
    if (Object.keys(noticeErrors(form)).length) {
      haptic.warn();
      return;
    }
    setBusy("save");
    const { status, data } = await request(noticesPath(branch.slug, id ?? undefined), { method: id ? "PATCH" : "POST", body: noticePayload(form) });
    if (status === 200 || status === 201) {
      haptic.success();
      setOriginal(form);
      setBusy("");
      backToList("notices", branch.slug);
      return;
    }
    const answer = saveProblem(status, data);
    haptic.warn();
    setServerFields(answer.fields);
    setProblem(answer.message);
    setBusy("");
  };

  const remove = async () => {
    if (!branch || !id) return;
    setBusy("remove");
    setProblem(null);
    const { status, data } = await request(noticesPath(branch.slug, id), { method: "DELETE" });
    if (status === 204 || status === 404) {
      haptic.success();
      setBusy("");
      backToList("notices", branch.slug);
      return;
    }
    setProblem(saveProblem(status, data).message);
    setBusy("");
  };

  const title = id ? "Edit notice" : "New notice";
  if (!signedIn) return <Screen title={title} back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title={title} back><NoBranch /></Screen>;
  const ready = Boolean(original);

  return (
    <Screen title={title} eyebrow={shortName(branch.name)} back>
      <View style={styles.pad}>
        <Field
          label="Title"
          value={form.title}
          onChangeText={(title) => set({ title })}
          placeholder="Youth fellowship this Friday"
          maxLength={NOTICE_TITLE_MAX}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.title}
        />
        <Field
          label="What it says"
          value={form.body}
          onChangeText={(body) => set({ body })}
          placeholder="All young people are welcome. We meet in the church hall at 17:00."
          maxLength={NOTICE_BODY_MAX}
          multiline
          textAlignVertical="top"
          style={styles.long}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.body}
          hint="Leave a blank line between paragraphs."
        />
        <View style={styles.row}>
          <PickField
            label="Shows from"
            value={shortDate(form.starts_on)}
            placeholder="Choose a day"
            icon={<CalendarDots size={18} color={c.ink2} />}
            error={errors.starts_on}
            onPress={() => void pickDate(form.starts_on).then((day) => day && set({ starts_on: day }))}
          />
          <PickField
            label="Last day"
            value={shortDate(form.ends_on)}
            placeholder="No end"
            icon={<CalendarDots size={18} color={c.ink2} />}
            error={errors.ends_on}
            onClear={() => set({ ends_on: "" })}
            onPress={() => void pickDate(form.ends_on || form.starts_on).then((day) => day && set({ ends_on: day }))}
          />
        </View>
      </View>
      <View style={styles.pad}>
        <Group footer="A pinned notice stays at the top of your branch's notices.">
          <ToggleRow title="Pin to the top" value={form.is_pinned} onChange={(is_pinned) => set({ is_pinned })} disabled={!ready} />
        </Group>
        {!id ? (
          <Group footer="Members who turned on notices in the app get it on their phone. At night, or when it shows from a later day, it waits until 07:00.">
            <ToggleRow title="Send to members' phones" value={form.send_to_phones} onChange={(send_to_phones) => set({ send_to_phones })} />
          </Group>
        ) : phones ? (
          <T v="footnote" color="ink2">{phones}</T>
        ) : null}
      </View>
      <View style={styles.pad}>
        <Problem text={problem} />
        <Button label={id ? "Save changes" : "Post the notice"} onPress={() => void save()} busy={busy === "save"} disabled={!ready || (Boolean(id) && !dirty)} />
        {!id ? <T v="footnote" color="ink2" center>Members see it on your branch's page and in the app from the first day.</T> : null}
      </View>
      {id && ready ? (
        <View style={styles.pad}>
          <RemoveRow what="notice" onRemove={() => void remove()} busy={busy === "remove"} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 8, gap: 16 },
  row: { flexDirection: "row", gap: 12 },
  long: { minHeight: 150 },
});
