// Staff: add a sermon by its YouTube link, or change one. YouTube fills in the title,
// date and words through our server; the person checks them and saves.
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { sameForm, saveProblem, shortDate } from "../../lib/staffContent.js";
import {
  SERMON_DESCRIPTION_MAX, SERMON_SERIES_MAX, SERMON_TITLE_MAX, VERSE_MAX, VIDEO_LINK_MAX, emptySermon, lookupAnswer, lookupPath,
  sermonErrors, sermonForm, sermonPayload, sermonsPath, videoIdFrom, withDetails, zambiaToday,
} from "../../lib/staffWords.js";
import { haptic } from "../../platform/haptics";
import { pickDate, pickTime } from "../../platform/pickers";
import { useStaff } from "../../state/staff";
import { backToList, useLeaveGuard, useStaffBranch, type StaffSermon } from "../../state/staffContent";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Field } from "../../ui/Field";
import { Group, ToggleRow } from "../../ui/Group";
import { CalendarDots, ClipboardText, Clock, YoutubeLogo } from "../../ui/icons";
import { VideoPicture } from "../../ui/Media";
import { Screen } from "../../ui/Screen";
import { NoBranch, NotSignedIn, PickField, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Form = ReturnType<typeof emptySermon>;
type Lookup = ReturnType<typeof lookupAnswer>;

export default function StaffSermonForm() {
  const params = useLocalSearchParams<{ branch?: string; id?: string }>();
  const staff = useStaff();
  const { branch } = useStaffBranch(params.branch);
  const { c } = useTheme();
  const id = params.id ? Number(params.id) : null;
  const adding = !id;
  const [original, setOriginal] = useState<Form | null>(adding ? emptySermon(zambiaToday()) : null);
  const [form, setForm] = useState<Form>(emptySermon(zambiaToday()));
  const [videoId, setVideoId] = useState("");
  const [live, setLive] = useState(false);
  // The last answer from YouTube, and the video it was for.
  const [answer, setAnswer] = useState<{ video: string; lookup: Lookup } | null>(null);
  const [lookingFor, setLookingFor] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const asked = useRef(0);
  const signedIn = staff.status === "signed-in";
  const { request } = staff;

  // A saved sermon: its words, day and time as they are now.
  useEffect(() => {
    if (!id || !branch || !signedIn) return;
    let current = true;
    void request(sermonsPath(branch.slug, id)).then(({ status, data }) => {
      if (!current) return;
      if (status === 200) {
        const sermon = data as StaffSermon;
        const loaded = { ...emptySermon(""), ...sermonForm(sermon) };
        setOriginal(loaded);
        setForm(loaded);
        setVideoId(sermon.video_id);
        setLive(sermon.is_live);
      } else {
        setProblem(saveProblem(status, data).message);
      }
    });
    return () => {
      current = false;
    };
  }, [id, branch, signedIn, request]);

  // A new sermon: ask YouTube about the link as soon as it is a real one.
  const linked = adding ? videoIdFrom(form.video) : "";
  const findDetails = async (video: string) => {
    if (!branch || !video) return;
    const ticket = ++asked.current;
    setLookingFor(video);
    setProblem(null);
    const { status, data } = await request(lookupPath(branch.slug, video));
    if (ticket !== asked.current) return;
    const found = lookupAnswer(status, data);
    setLookingFor("");
    setAnswer({ video, lookup: found });
    if (found.kind === "found") {
      haptic.success();
      setForm((now) => withDetails(now, found.details));
    }
  };
  useEffect(() => {
    if (!adding) return;
    asked.current++;
    if (!linked) return;
    const wait = setTimeout(() => void findDetails(linked), 300);
    return () => clearTimeout(wait);
    // findDetails reads the latest branch and request; the link is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, adding]);

  const dirty = Boolean(original) && !sameForm(form, original as Form) && !busy;
  useLeaveGuard(dirty);

  const errors = { ...(tried ? sermonErrors(form, adding) : {}), ...serverFields } as Record<string, string>;
  const set = (patch: Partial<Form>) => {
    setForm((now) => ({ ...now, ...patch }));
    setServerFields({});
  };

  const paste = async () => {
    const text = (await Clipboard.getStringAsync().catch(() => "")).trim();
    if (!text) {
      setProblem("There's no link copied yet. In YouTube, tap Share under the video, then Copy link.");
      return;
    }
    set({ video: text.slice(0, VIDEO_LINK_MAX) });
  };

  const save = async () => {
    if (!branch) return;
    setTried(true);
    setProblem(null);
    if (Object.keys(sermonErrors(form, adding)).length) {
      haptic.warn();
      return;
    }
    setBusy(true);
    const { status, data } = await request(sermonsPath(branch.slug, id ?? undefined), { method: id ? "PATCH" : "POST", body: sermonPayload(form, adding) });
    if (status === 200 || status === 201) {
      haptic.success();
      setOriginal(form);
      setBusy(false);
      backToList("sermons", branch.slug);
      return;
    }
    const answer = saveProblem(status, data);
    haptic.warn();
    setServerFields(answer.fields);
    setProblem(answer.message);
    setBusy(false);
  };

  const title = adding ? "Add a sermon" : "Edit sermon";
  if (!signedIn) return <Screen title={title} back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title={title} back><NoBranch /></Screen>;
  const ready = Boolean(original);
  const lookup = adding && answer?.video === linked ? answer.lookup : null;
  const looking = adding && linked !== "" && lookingFor === linked;
  const picture = adding ? linked : videoId;
  const showDetails = !adding || (lookup !== null && ["found", "not_found", "unavailable"].includes(lookup.kind));
  const lookupNote = lookup && lookup.kind !== "found" ? lookup.message : null;

  return (
    <Screen title={title} eyebrow={shortName(branch.name)} back>
      {adding ? (
        <View style={styles.pad}>
          {branch.youtube_linked ? (
            <T v="footnote" color="ink2">
              Videos on your branch's YouTube channel arrive in Sermons by themselves. Add one here only if it didn't, such as a video on another channel.
            </T>
          ) : null}
          <Field
            label="YouTube link"
            value={form.video}
            onChangeText={(video) => set({ video })}
            placeholder="https://youtu.be/..."
            maxLength={VIDEO_LINK_MAX}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            icon={<YoutubeLogo size={20} color={c.ink2} />}
            error={errors.video}
            hint="In YouTube, tap Share under the video, then Copy link."
          />
          <Button label="Paste the link" kind="secondary" small icon={<ClipboardText size={18} color={c.ink} />} onPress={() => void paste()} />
        </View>
      ) : null}

      {picture ? (
        <View style={styles.pad}>
          <VideoPicture videoId={picture} live={live} />
          {adding && looking ? (
            <View style={styles.busy}>
              <ActivityIndicator color={c.ink2} />
              <T v="footnote" color="ink2">Getting the video's details from YouTube</T>
            </View>
          ) : null}
          {adding && lookup?.kind === "found" ? (
            <T v="footnote" color="ink2">
              {lookup.details.channel ? `From ${lookup.details.channel} on YouTube. ` : ""}Check the details below, then add it.
            </T>
          ) : null}
        </View>
      ) : null}

      {lookupNote ? (
        <View style={styles.pad}>
          <Problem text={lookupNote} />
          {lookup?.kind === "duplicate" && lookup.sermon ? (
            <Button
              label="Open that sermon"
              kind="secondary"
              small
              onPress={() => router.replace({ pathname: "/staff/sermon", params: { branch: branch.slug, id: String(lookup.sermon) } })}
            />
          ) : null}
          {lookup?.kind === "unavailable" || lookup?.kind === "offline" ? (
            <Button label="Try again" kind="secondary" small onPress={() => void findDetails(linked)} />
          ) : null}
        </View>
      ) : null}

      {showDetails ? (
        <>
          <View style={styles.pad}>
            <Field
              label="Title"
              value={form.title}
              onChangeText={(value) => set({ title: value })}
              placeholder="Sunday service: the good shepherd"
              maxLength={SERMON_TITLE_MAX}
              autoCapitalize="sentences"
              editable={ready}
              error={errors.title}
            />
            <View style={styles.row}>
              <PickField
                label="Day preached"
                value={shortDate(form.day)}
                placeholder="Choose a day"
                icon={<CalendarDots size={18} color={c.ink2} />}
                error={errors.day}
                onPress={() => void pickDate(form.day).then((day) => day && set({ day }))}
              />
              <PickField
                label="Time"
                value={form.time}
                placeholder="Choose"
                icon={<Clock size={18} color={c.ink2} />}
                error={errors.time}
                onPress={() => void pickTime(form.time).then((time) => time && set({ time }))}
              />
            </View>
            <Field
              label="Series"
              value={form.series}
              onChangeText={(series) => set({ series })}
              placeholder="Leave empty if it isn't part of a series"
              maxLength={SERMON_SERIES_MAX}
              autoCapitalize="sentences"
              editable={ready}
              error={errors.series}
            />
            <Field
              label="Bible verse"
              value={form.reference_verse}
              onChangeText={(reference_verse) => set({ reference_verse })}
              placeholder="John 10:11"
              maxLength={VERSE_MAX}
              autoCapitalize="sentences"
              editable={ready}
              error={errors.reference_verse}
            />
            <Field
              label="Description"
              value={form.description}
              onChangeText={(description) => set({ description })}
              placeholder="A few words about the sermon"
              maxLength={SERMON_DESCRIPTION_MAX}
              multiline
              textAlignVertical="top"
              style={styles.long}
              autoCapitalize="sentences"
              editable={ready}
              error={errors.description}
            />
          </View>
          <View style={styles.pad}>
            <Group footer="Hidden sermons stay off the website and the app. Sermons can't be removed, because YouTube would bring them back, so hide one instead.">
              <ToggleRow title="Hide from members" value={form.is_hidden} onChange={(is_hidden) => set({ is_hidden })} disabled={!ready} />
            </Group>
          </View>
        </>
      ) : null}

      <View style={styles.pad}>
        <Problem text={problem} />
        {showDetails ? (
          <Button
            label={adding ? "Add the sermon" : "Save changes"}
            onPress={() => void save()}
            busy={busy}
            disabled={!ready || looking || (!adding && !dirty)}
          />
        ) : null}
        {adding && showDetails ? <T v="footnote" color="ink2" center>Members see it in Sermons straight away, unless it's hidden.</T> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 8, gap: 16 },
  row: { flexDirection: "row", gap: 12 },
  long: { minHeight: 140 },
  busy: { flexDirection: "row", alignItems: "center", gap: 10 },
});
