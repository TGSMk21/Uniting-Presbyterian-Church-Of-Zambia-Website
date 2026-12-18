// Staff: write a post for Facebook and WhatsApp, or change one, and plan the day and time it
// goes out (in Zambia's time). Saved through the dashboard's own address (T33).
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  FACEBOOK_MAX, LINK_MAX, TITLE_MAX, WHATSAPP_MAX, emptyPost, plannedTooEarly, postErrors, postForm, postPayload, postsPath,
  whenText, plannedFor, zambiaToday,
} from "../../lib/socialPosts.js";
import { sameForm, saveProblem, shortDate } from "../../lib/staffContent.js";
import { haptic } from "../../platform/haptics";
import { pickDate, pickTime } from "../../platform/pickers";
import { useStaff } from "../../state/staff";
import { useLeaveGuard } from "../../state/staffContent";
import { usePostPlace, useRefreshReminders, type SocialPost } from "../../state/socialPosts";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Field } from "../../ui/Field";
import { CalendarDots, Clock } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NotSignedIn, PickField, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Form = ReturnType<typeof emptyPost>;
const LATE = "Please choose a time that hasn't passed.";

export default function StaffPostForm() {
  const params = useLocalSearchParams<{ scope?: string; id?: string }>();
  const staff = useStaff();
  const { place } = usePostPlace(params.scope);
  const refreshReminders = useRefreshReminders();
  const { c } = useTheme();
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null;
  const [original, setOriginal] = useState<Form | null>(id ? null : emptyPost());
  const [loaded, setLoaded] = useState<SocialPost | null>(null);
  const [form, setForm] = useState<Form>(emptyPost());
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const signedIn = staff.status === "signed-in";
  const { request } = staff;
  const scope = place?.slug ?? "";

  useEffect(() => {
    if (!id || !scope || !signedIn) return;
    let live = true;
    void request(postsPath(scope, id)).then(({ status, data }) => {
      if (!live) return;
      if (status === 200) {
        const post = data as SocialPost;
        const start = postForm(post);
        setLoaded(post);
        setOriginal(start);
        setForm(start);
      } else {
        setProblem(saveProblem(status, data).message);
      }
    });
    return () => {
      live = false;
    };
  }, [id, scope, signedIn, request]);

  const dirty = Boolean(original) && !sameForm(form, original as Form) && !busy;
  useLeaveGuard(dirty);

  const late = plannedTooEarly(form, id ? original : null);
  const errors = {
    ...(tried ? postErrors(form) : {}),
    ...(tried && late ? { planned_for: LATE } : {}),
    ...serverFields,
  } as Record<string, string>;
  const set = (patch: Partial<Form>) => {
    setForm((now) => ({ ...now, ...patch }));
    setServerFields({});
  };

  const save = async () => {
    if (!scope) return;
    setTried(true);
    setProblem(null);
    if (Object.keys(postErrors(form)).length || late) {
      haptic.warn();
      return;
    }
    setBusy(true);
    const payload = postPayload(form);
    const { status, data } = await request(postsPath(scope, id ?? undefined), { method: id ? "PATCH" : "POST", body: payload });
    if (status === 200 || status === 201) {
      haptic.success();
      setOriginal(form);
      setBusy(false);
      const saved = data as SocialPost;
      // Someone who has just chosen a time is asked to allow reminders.
      void refreshReminders(scope, Boolean(payload.planned_for));
      if (id && router.canGoBack()) router.back();
      else router.replace({ pathname: "/staff/post", params: { scope, id: String(saved.id) } });
      return;
    }
    const answer = saveProblem(status, data);
    haptic.warn();
    setServerFields(answer.fields);
    setProblem(status === 409 && typeof (data as { detail?: string })?.detail === "string" ? (data as { detail: string }).detail : answer.message);
    setBusy(false);
  };

  const title = id ? "Change the post" : "New post";
  if (!signedIn) return <Screen title={title} back><NotSignedIn /></Screen>;
  if (!place) return <Screen title={title} back><View style={styles.pad}><Problem text="You can't do this for this branch's posts." /></View></Screen>;
  const ready = Boolean(original);
  const sendsBack = loaded?.status === "approved" && !loaded.may_approve;
  const planned = plannedFor(form.date, form.time);

  return (
    <Screen title={title} eyebrow={shortName(place.name)} back>
      <View style={styles.pad}>
        <Field
          label="Name"
          value={form.title}
          onChangeText={(value) => set({ title: value })}
          placeholder="Youth day this Saturday"
          maxLength={TITLE_MAX}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.title}
          hint="Only staff see the name. It is how the post is found in the lists."
        />
        <Field
          label="Words for WhatsApp"
          value={form.whatsapp_text}
          onChangeText={(value) => set({ whatsapp_text: value })}
          placeholder="*Youth day* this Saturday at 09:00. All young people are welcome."
          maxLength={WHATSAPP_MAX}
          multiline
          textAlignVertical="top"
          style={styles.long}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.whatsapp_text}
          hint="Short is best. Words between stars show in bold on WhatsApp."
        />
        <Field
          label="Words for Facebook"
          value={form.facebook_text}
          onChangeText={(value) => set({ facebook_text: value })}
          placeholder="Youth day is this Saturday at 09:00 in the church hall."
          maxLength={FACEBOOK_MAX}
          multiline
          textAlignVertical="top"
          style={styles.long}
          autoCapitalize="sentences"
          editable={ready}
          error={errors.facebook_text}
        />
        <Field
          label="Link (optional)"
          value={form.link}
          onChangeText={(value) => set({ link: value })}
          placeholder="https://"
          maxLength={LINK_MAX}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          editable={ready}
          error={errors.link}
          hint="Added after the words if they don't have it already."
        />
        <View style={styles.row}>
          <PickField
            label="Day it goes out"
            value={shortDate(form.date)}
            placeholder="Not planned"
            icon={<CalendarDots size={18} color={c.ink2} />}
            error={errors.planned_for}
            onClear={() => set({ date: "", time: "" })}
            onPress={() => void pickDate(form.date || zambiaToday()).then((day) => day && set({ date: day }))}
          />
          <PickField
            label="Time"
            value={form.time}
            placeholder="Choose"
            icon={<Clock size={18} color={c.ink2} />}
            onPress={() => void pickTime(form.time).then((time) => time && set({ time }))}
          />
        </View>
        <T v="footnote" color="ink2">
          {planned
            ? `Goes out ${whenText(planned)}, Zambia time. Your phone reminds you then.`
            : "Plan a day and time and your phone reminds you when it is due. It also shows on the website's calendar."}
        </T>
      </View>
      <View style={styles.pad}>
        <Problem text={problem} />
        {sendsBack ? <T v="footnote" color="ink2" center>It is approved. Changing the words or the link sends it back to the minister.</T> : null}
        <Button label={id ? "Save changes" : "Save as a draft"} onPress={() => void save()} busy={busy} disabled={!ready || (Boolean(id) && !dirty)} />
        {!id ? <T v="footnote" color="ink2" center>Then send it to the minister from the post's page.</T> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 8, gap: 16 },
  row: { flexDirection: "row", gap: 12 },
  long: { minHeight: 130 },
});
