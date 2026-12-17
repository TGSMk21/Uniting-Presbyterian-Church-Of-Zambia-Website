// Staff: add an event, or change or remove one, with photos taken now or chosen from the
// phone. Photos are made smaller on the phone first. A new event's photos are sent once
// the event is saved; an existing event's photos are sent at once.
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { todayIso } from "../../lib/events.js";
import {
  EVENT_DETAILS_MAX, EVENT_PLACE_MAX, EVENT_TITLE_MAX, MAX_PHOTOS, UPLOAD_TIMEOUT_MS, emptyEvent, eventErrors, eventForm, eventPayload,
  eventsPath, photosPath, sameForm, saveProblem, shortDate,
} from "../../lib/staffContent.js";
import { haptic } from "../../platform/haptics";
import { photoForm, pickPhoto, type Photo } from "../../platform/photos";
import { pickDate, pickTime } from "../../platform/pickers";
import { useStaff } from "../../state/staff";
import { backToList, useLeaveGuard, useStaffBranch, type StaffEvent, type StaffPhoto } from "../../state/staffContent";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Field } from "../../ui/Field";
import { CalendarDots, Camera, Clock, Images, MapPin, X } from "../../ui/icons";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { NoBranch, NotSignedIn, PickField, Problem, RemoveRow } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Form = ReturnType<typeof emptyEvent>;
type Waiting = { key: string; photo: Photo; sending: boolean };

export default function StaffEventForm() {
  const params = useLocalSearchParams<{ branch?: string; id?: string }>();
  const staff = useStaff();
  const { branch } = useStaffBranch(params.branch);
  const { c } = useTheme();
  const [id, setId] = useState<number | null>(params.id ? Number(params.id) : null);
  const [original, setOriginal] = useState<Form | null>(params.id ? null : emptyEvent(todayIso()));
  const [form, setForm] = useState<Form>(emptyEvent(todayIso()));
  const [photos, setPhotos] = useState<StaffPhoto[]>([]);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "remove">("");
  const [problem, setProblem] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const signedIn = staff.status === "signed-in";
  const { request } = staff;
  const loadId = params.id ? Number(params.id) : null;

  useEffect(() => {
    if (!loadId || !branch || !signedIn) return;
    let live = true;
    void request(eventsPath(branch.slug, loadId)).then(({ status, data }) => {
      if (!live) return;
      if (status === 200) {
        const event = data as StaffEvent;
        const loaded = eventForm(event);
        setOriginal(loaded);
        setForm(loaded);
        setPhotos(event.photos ?? []);
      } else {
        setProblem(saveProblem(status, data).message);
      }
    });
    return () => {
      live = false;
    };
  }, [loadId, branch, signedIn, request]);

  const unsentPhotos = !id && waiting.length > 0;
  const dirty = Boolean(original) && (!sameForm(form, original as Form) || unsentPhotos) && busy === "";
  useLeaveGuard(dirty);

  const errors = { ...(tried ? eventErrors(form) : {}), ...serverFields } as Record<string, string>;
  const set = (patch: Partial<Form>) => {
    setForm((now) => ({ ...now, ...patch }));
    setServerFields({});
  };

  // Sends one photo to a saved event; true if it arrived.
  const send = async (eventId: number, item: Waiting) => {
    if (!branch) return false;
    setWaiting((list) => list.map((w) => (w.key === item.key ? { ...w, sending: true } : w)));
    const body = await photoForm(item.photo);
    const { status, data } = await request(photosPath(branch.slug, eventId), { method: "POST", body, timeoutMs: UPLOAD_TIMEOUT_MS });
    if (status === 201 && Array.isArray((data as { photos?: StaffPhoto[] })?.photos)) {
      setPhotos((data as { photos: StaffPhoto[] }).photos);
      setWaiting((list) => list.filter((w) => w.key !== item.key));
      return true;
    }
    setWaiting((list) => list.map((w) => (w.key === item.key ? { ...w, sending: false } : w)));
    setPhotoNote((saveProblem(status, data).fields as Record<string, string>).image ?? "A photo couldn't be sent. Tap it to try again, or remove it.");
    return false;
  };

  const addPhoto = async (source: "camera" | "library") => {
    setPhotoNote(null);
    if (photos.length + waiting.length >= MAX_PHOTOS) {
      setPhotoNote(`An event can have up to ${MAX_PHOTOS} photos. Remove one first.`);
      return;
    }
    const result = await pickPhoto(source);
    if ("denied" in result) {
      setPhotoNote("The camera isn't allowed for UPCZ. You can allow it in your phone's settings, or choose a photo instead.");
      return;
    }
    if ("failed" in result) {
      setPhotoNote("That photo couldn't be opened. Please try another.");
      return;
    }
    if (!("photo" in result)) return;
    const item = { key: `${Date.now()}-${Math.random()}`, photo: result.photo, sending: false };
    setWaiting((list) => [...list, item]);
    if (id) await send(id, item);
  };

  const removePhoto = async (photoId: number) => {
    if (!branch || !id) return;
    setChosen(null);
    const { status, data } = await request(photosPath(branch.slug, id, photoId), { method: "DELETE" });
    if (status === 200 && Array.isArray((data as { photos?: StaffPhoto[] })?.photos)) {
      haptic.success();
      setPhotos((data as { photos: StaffPhoto[] }).photos);
    } else {
      setPhotoNote(saveProblem(status, data).message);
    }
  };

  const save = async () => {
    if (!branch) return;
    setTried(true);
    setProblem(null);
    if (Object.keys(eventErrors(form)).length) {
      haptic.warn();
      return;
    }
    setBusy("save");
    const { status, data } = await request(eventsPath(branch.slug, id ?? undefined), { method: id ? "PATCH" : "POST", body: eventPayload(form) });
    if (status !== 200 && status !== 201) {
      const answer = saveProblem(status, data);
      haptic.warn();
      setServerFields(answer.fields);
      setProblem(answer.message);
      setBusy("");
      return;
    }
    const savedId = (data as StaffEvent).id;
    setId(savedId);
    setOriginal(form);
    let allSent = true;
    for (const item of waiting) allSent = (await send(savedId, item)) && allSent;
    if (!allSent) {
      // The event is saved; stay here so the missing photos can be sent again.
      setProblem("The event is saved, but not every photo arrived. Tap a photo marked Not sent to try again.");
      setBusy("");
      return;
    }
    haptic.success();
    backToList("events", branch.slug);
  };

  const remove = async () => {
    if (!branch || !id) return;
    setBusy("remove");
    setProblem(null);
    const { status, data } = await request(eventsPath(branch.slug, id), { method: "DELETE" });
    if (status === 204 || status === 404) {
      haptic.success();
      backToList("events", branch.slug);
      return;
    }
    setProblem(saveProblem(status, data).message);
    setBusy("");
  };

  const title = params.id ? "Edit event" : "New event";
  if (!signedIn) return <Screen title={title} back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title={title} back><NoBranch /></Screen>;
  const ready = Boolean(original);
  const full = photos.length + waiting.length >= MAX_PHOTOS;

  return (
    <Screen title={title} eyebrow={shortName(branch.name)} back>
      <View style={styles.pad}>
        <Field label="Title" value={form.title} onChangeText={(t) => set({ title: t })} placeholder="Harvest thanksgiving"
          maxLength={EVENT_TITLE_MAX} autoCapitalize="sentences" editable={ready} error={errors.title} />
        <PickField label="Day" value={shortDate(form.date)} placeholder="Choose a day" icon={<CalendarDots size={18} color={c.ink2} />}
          error={errors.date} onPress={() => void pickDate(form.date).then((day) => day && set({ date: day }))} />
        <View style={styles.row}>
          <PickField label="Starts" value={form.start_time} placeholder="Time" icon={<Clock size={18} color={c.ink2} />}
            error={errors.start_time} onPress={() => void pickTime(form.start_time).then((t) => t && set({ start_time: t }))} />
          <PickField label="Ends" value={form.end_time} placeholder="Time" icon={<Clock size={18} color={c.ink2} />}
            error={errors.end_time} onPress={() => void pickTime(form.end_time || form.start_time).then((t) => t && set({ end_time: t }))} />
        </View>
        <Field label="Place" value={form.location} onChangeText={(location) => set({ location })} placeholder="Church hall"
          maxLength={EVENT_PLACE_MAX} autoCapitalize="sentences" editable={ready} error={errors.location}
          icon={<MapPin size={18} color={c.ink2} />} />
        <Field label="Details" value={form.details} onChangeText={(details) => set({ details })}
          placeholder="What happens, who it's for, and anything to bring."
          maxLength={EVENT_DETAILS_MAX} multiline textAlignVertical="top" style={styles.long} autoCapitalize="sentences"
          editable={ready} error={errors.details} />
      </View>

      <View style={styles.pad}>
        <T v="subhead" color="ink2" style={styles.label}>Photos</T>
        {photos.length || waiting.length ? (
          <View style={styles.grid}>
            {photos.map((p) => (
              <View key={p.id} style={styles.cell}>
                <Press onPress={() => setChosen((now) => (now === p.id ? null : p.id))} accessibilityLabel="Photo. Tap to remove it" scaleTo={0.96} style={styles.fill}>
                  <Image source={{ uri: p.thumb || p.url }} style={[styles.thumb, { backgroundColor: c.sunken }]} contentFit="cover" />
                </Press>
                {chosen === p.id ? (
                  <Press onPress={() => void removePhoto(p.id)} accessibilityLabel="Remove this photo" style={[styles.badge, { backgroundColor: c.red }]}>
                    <X size={14} color="#FFFFFF" weight="bold" />
                    <T v="caption" style={styles.badgeText}>Remove</T>
                  </Press>
                ) : null}
              </View>
            ))}
            {waiting.map((w) => (
              <View key={w.key} style={styles.cell}>
                <Press
                  onPress={() => (id && !w.sending ? void send(id, w) : setWaiting((list) => list.filter((x) => x.key !== w.key)))}
                  accessibilityLabel={id ? (w.sending ? "Photo being sent" : "Photo not sent. Tap to try again") : "Photo to send with the event. Tap to take it out"}
                  scaleTo={0.96}
                  style={styles.fill}
                >
                  <Image source={{ uri: w.photo.uri }} style={[styles.thumb, { backgroundColor: c.sunken, opacity: 0.7 }]} contentFit="cover" />
                </Press>
                <View style={[styles.badge, { backgroundColor: c.surface }]} pointerEvents="none">
                  {w.sending ? <ActivityIndicator size="small" color={c.tint} /> : null}
                  <T v="caption" color="ink">{w.sending ? "Sending" : id ? "Not sent" : "Tap to take out"}</T>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.row}>
          <Button label="Take a photo" kind="secondary" small icon={<Camera size={18} color={c.ink} />} onPress={() => void addPhoto("camera")} disabled={!ready || full} style={styles.flex} />
          <Button label="Choose" kind="secondary" small icon={<Images size={18} color={c.ink} />} onPress={() => void addPhoto("library")} disabled={!ready || full} style={styles.flex} />
        </View>
        <Problem text={photoNote} />
        {!id && waiting.length ? <T v="footnote" color="ink2">These photos are sent when you save the event.</T> : null}
      </View>

      <View style={styles.pad}>
        <Problem text={problem} />
        <Button
          label={params.id ? "Save changes" : "Add the event"}
          onPress={() => void save()}
          busy={busy === "save"}
          disabled={!ready || (Boolean(id) && !dirty)}
        />
      </View>
      {id && params.id && ready ? (
        <View style={styles.pad}>
          <RemoveRow what="event" onRemove={() => void remove()} busy={busy === "remove"} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 8, gap: 16 },
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  long: { minHeight: 150 },
  label: { marginLeft: 4, marginBottom: -8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { width: "31%", aspectRatio: 1 },
  fill: { width: "100%", height: "100%" },
  thumb: { width: "100%", height: "100%", borderRadius: 14 },
  badge: { position: "absolute", left: 6, right: 6, bottom: 6, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 4 },
  badgeText: { color: "#FFFFFF" },
});
