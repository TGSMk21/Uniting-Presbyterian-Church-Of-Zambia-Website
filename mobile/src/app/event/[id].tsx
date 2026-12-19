// An event in a sheet: when and where at a glance, the details, photos, and one action that
// puts it in the phone's calendar with a reminder the evening before and the morning of.
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addToPhoneCalendar, removeFromPhoneCalendar } from "../../lib/calendarStore.js";
import { eventLabel, formatTime, todayIso } from "../../lib/events.js";
import { phoneCalendar } from "../../platform/calendar";
import { haptic } from "../../platform/haptics";
import { prefs } from "../../platform/prefs";
import { cancelEventReminders, reminderStatus, scheduleEventReminders } from "../../platform/reminders";
import { shareText } from "../../platform/share";
import { useApp } from "../../state/app";
import { useChurchEvent } from "../../state/lookup";
import { DateStamp, Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { CalendarCheck, CalendarPlus, Clock, MapPin, ShareNetwork, X } from "../../ui/icons";
import { Press } from "../../ui/Press";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { useT } from "../../state/language";

type CalResult = "added" | "denied" | "failed" | "unavailable" | null;

export default function EventSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { event, loading } = useChurchEvent(id);
  const { added, toggleAdded, profile, markEventsSeen } = useApp();
  const { c } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [cal, setCal] = useState<CalResult>(null);
  const [remindersOn, setRemindersOn] = useState(false);
  const isAdded = event ? added.includes(String(event.id)) : false;

  useEffect(() => {
    if (isAdded) void reminderStatus().then((s) => setRemindersOn(s === "granted"));
  }, [isAdded]);

  // Opening an event (from a list or a notification) counts as seeing it.
  const seenId = event?.id;
  useEffect(() => {
    if (seenId != null) markEventsSeen([seenId]);
  }, [seenId, markEventsSeen]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/events"));

  if (!event) {
    return (
      <View style={[styles.fill, { backgroundColor: c.surface }]}>
        <CloseButton onPress={close} />
        {loading ? null : <Empty title={t("This event isn't on this phone")} text={t("Connect to the internet and open Events again.")} />}
      </View>
    );
  }

  const today = todayIso();
  const past = event.date < today;
  const start = formatTime(event.start_time);
  const end = formatTime(event.end_time);
  const paragraphs = String(event.details ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const toggle = async () => {
    setBusy(true);
    const wasAdded = isAdded;
    const list = await toggleAdded(event.id);
    const nowAdded = list.includes(String(event.id));
    if (!wasAdded && nowAdded) {
      haptic.success();
      setCal(await addToPhoneCalendar(event, prefs, phoneCalendar));
      setRemindersOn(await scheduleEventReminders(event, profile.branchSlug));
    } else if (wasAdded && !nowAdded) {
      haptic.tap();
      await removeFromPhoneCalendar(event, prefs, phoneCalendar);
      await cancelEventReminders(event.id);
      setCal(null);
      setRemindersOn(false);
    }
    setBusy(false);
  };

  const note = past
    ? t("This event has passed.")
    : isAdded
      ? [
          cal === "added" ? t("In your phone's calendar.") : null,
          cal === "denied" ? t("Not put in your phone's calendar, because calendar access is off. You can allow it in your phone's settings.") : null,
          cal === "failed" ? t("Your phone's calendar couldn't be updated. The event is still saved in this app.") : null,
          Platform.OS === "web"
            ? t("Reminders work in the app on your phone.")
            : remindersOn
              ? t("You'll get a reminder the evening before and the morning of.")
              : t("Reminders are off. Allow notifications for UPCZ to get them."),
        ].filter(Boolean).join(" ")
      : Platform.OS === "web"
        ? t("Saved in the app. Your phone's calendar and reminders work in the app on your phone.")
        : t("Adds it to your phone's calendar and reminds you the evening before and the morning of. Your phone asks first.");

  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <DateStamp iso={event.date} size={58} tone={past ? "past" : event.date === today ? "today" : "plain"} />
          <View style={styles.headActions}>
            <Press
              onPress={() =>
                void shareText({
                  title: event.title,
                  text: [event.title, `${eventLabel(event, today)}${start ? `, ${start}` : ""}`, event.location].filter(Boolean).join("\n"),
                })
              }
              accessibilityLabel={t("Share this event")}
              hitSlop={8}
              style={[styles.round, { backgroundColor: c.sunken }]}
            >
              <ShareNetwork size={18} color={c.ink} />
            </Press>
          </View>
        </View>

        <T v="title" accessibilityRole="header" selectable style={styles.title}>{event.title}</T>

        <View style={[styles.facts, { borderColor: c.hairline }]}>
          <View style={styles.fact}>
            <Clock size={18} color={c.ink2} />
            <T v="callout" style={styles.grow}>
              {eventLabel(event, today)}
              {start ? `, ${end ? t("{start} to {end}", { start, end }) : start}` : ""}
            </T>
          </View>
          {event.location ? (
            <View style={[styles.fact, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}>
              <MapPin size={18} color={c.ink2} />
              <T v="callout" style={styles.grow} selectable>{event.location}</T>
            </View>
          ) : null}
        </View>

        {paragraphs.map((p, i) => (
          <T key={i} v="readSmall" color="ink" selectable style={styles.para}>{p}</T>
        ))}

        {event.photos?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos} style={styles.photoRow}>
            {event.photos.map((photo) => (
              <Image
                key={photo.id}
                source={{ uri: photo.thumb || photo.url }}
                style={[styles.photo, { backgroundColor: c.sunken }]}
                contentFit="cover"
                transition={200}
                accessibilityLabel={t("Photo from the event")}
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.action}>
          {!past || isAdded ? (
            <Button
              label={isAdded ? (past ? t("Remove from my events") : t("Added to your calendar")) : t("Add to calendar")}
              kind={isAdded ? "secondary" : "primary"}
              busy={busy}
              icon={
                isAdded ? <CalendarCheck size={19} color={c.tint} weight="duotone" /> : <CalendarPlus size={19} color={c.onPrimary} />
              }
              onPress={toggle}
              accessibilityHint={isAdded ? t("Removes it from your calendar and cancels its reminders") : undefined}
            />
          ) : null}
          <Animated.View key={note} entering={FadeIn.duration(220)}>
            <T v="footnote" color="ink2" center style={styles.note}>{note}</T>
          </Animated.View>
        </View>
      </ScrollView>
      <CloseButton onPress={close} />
    </View>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  const t = useT();
  return (
    <Press onPress={onPress} accessibilityLabel={t("Close")} hitSlop={10} style={[styles.close, { backgroundColor: c.sunken }]}>
      <X size={17} color={c.ink2} weight="bold" />
    </Press>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 22, paddingTop: 26 },
  head: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingRight: 48 },
  headActions: { flexDirection: "row", gap: 10 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  close: { position: "absolute", top: 22, right: 20, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  title: { marginTop: 18, marginBottom: 16 },
  facts: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 18 },
  fact: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  grow: { flex: 1 },
  para: { marginBottom: 14 },
  photoRow: { marginHorizontal: -22, marginBottom: 8 },
  photos: { paddingHorizontal: 22, gap: 10 },
  photo: { width: 220, height: 150, borderRadius: 14 },
  action: { marginTop: 14, gap: 12 },
  note: { paddingHorizontal: 12 },
});
