// Events: what is coming at your branch, grouped by month, or a month calendar with the
// days marked. An event opens in a sheet that rises over the list. Since T39 this page opens
// from the calendar button on Today, and opening it marks every event on it as seen.
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { dayAria, dotsFor, eventsOnDate, formatTime, monthGrid, pastEvents, todayIso, upcoming } from "../lib/events.js";
import { dateLabel } from "../lib/favourites.js";
import { formatDate, weekdayShort } from "../lib/i18n/index.js";
import { eventsResource, sermonsResource } from "../lib/resources.js";
import { haptic } from "../platform/haptics";
import { syncReminders } from "../platform/reminders";
import { useApp } from "../state/app";
import { useLanguage } from "../state/language";
import type { ChurchEvent, Sermon } from "../state/types";
import { useResource } from "../state/useResource";
import { DateStamp, Empty, Rise, SavedNote } from "../ui/Bits";
import { useCardStyle } from "../ui/Card";
import { CalendarCheck, CaretLeft, CaretRight, Play } from "../ui/icons";
import { Press } from "../ui/Press";
import { Screen } from "../ui/Screen";
import { Segmented } from "../ui/Segmented";
import { T } from "../ui/Text";
import { useTheme } from "../ui/theme";

type Mode = "list" | "calendar";

const monthOf = (iso: string) => formatDate(iso.slice(0, 10), "monthYear");

const openEvent = (e: ChurchEvent) => router.push({ pathname: "/event/[id]", params: { id: String(e.id) } });

export default function Events() {
  const { profile, added, markEventsSeen } = useApp();
  const { t } = useLanguage();
  const slug = profile.branchSlug;
  const [mode, setMode] = useState<Mode>("list");
  const events = useResource<{ events: ChurchEvent[] }>(slug ? eventsResource(slug) : null);
  const sermons = useResource<{ sermons: Sermon[] }>(slug ? sermonsResource(slug) : null);
  const list = useMemo(() => events.data?.events ?? [], [events.data]);

  // Everything on the page now counts as seen, so the badge on Today clears.
  useEffect(() => {
    markEventsSeen(upcoming(list, todayIso()).map((e: ChurchEvent) => e.id));
  }, [list, markEventsSeen]);

  // Keep reminders in step with the latest times, once the branch's events are known.
  useEffect(() => {
    if (events.source === "api" && slug) void syncReminders(list, slug, added);
  }, [events.source, list, slug, added]);

  return (
    <Screen title={t("Events")} back onRefresh={() => Promise.all([events.refresh(), sermons.refresh()])}>
      <View style={styles.switch}>
        <Segmented
          options={[
            { key: "list", label: t("Coming up") },
            { key: "calendar", label: t("Calendar") },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>
      <SavedNote entry={events} onRetry={events.refresh} style={styles.note} />
      {mode === "list" ? (
        <EventList events={list} loading={events.status === "loading" && !list.length} />
      ) : (
        <CalendarView events={list} sermons={sermons.data?.sermons ?? []} />
      )}
    </Screen>
  );
}

function EventList({ events, loading }: { events: ChurchEvent[]; loading: boolean }) {
  const { t, lang } = useLanguage();
  const today = todayIso();
  const ahead = upcoming(events, today) as ChurchEvent[];
  const past = (pastEvents(events, today) as ChurchEvent[]).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const months = useMemo(() => {
    const groups: { month: string; items: ChurchEvent[] }[] = [];
    for (const e of [...ahead].sort((a, b) => (a.date + (a.start_time ?? "")).localeCompare(b.date + (b.start_time ?? "")))) {
      const m = monthOf(e.date);
      const last = groups[groups.length - 1];
      if (last?.month === m) last.items.push(e);
      else groups.push({ month: m, items: [e] });
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahead, lang]);

  if (loading) return null;
  if (!ahead.length && !past.length) {
    return <Empty title={t("Nothing planned yet")} text={t("Services, meetings and gatherings at your branch appear here when they are announced.")} />;
  }
  let i = 0;
  return (
    <>
      {months.length ? (
        months.map((g) => (
          <Rise key={g.month} i={i++} style={styles.pad}>
            <T v="label" color="ink2" style={styles.month}>{g.month}</T>
            <EventCard events={g.items} today={today} />
          </Rise>
        ))
      ) : (
        <Rise i={0} style={styles.pad}>
          <T v="callout" color="ink2" style={styles.quiet}>{t("Nothing coming up at your branch just now.")}</T>
        </Rise>
      )}
      {past.length ? (
        <Rise i={i++} style={styles.pad}>
          <T v="label" color="ink3" style={styles.month}>{t("Recently")}</T>
          <EventCard events={past} today={today} past />
        </Rise>
      ) : null}
    </>
  );
}

function EventCard({ events, today, past }: { events: ChurchEvent[]; today: string; past?: boolean }) {
  const { c } = useTheme();
  const { t } = useLanguage();
  const { added } = useApp();
  const card = useCardStyle();
  return (
    <View style={[card, styles.rows]}>
      {events.map((e, k) => {
        const isAdded = added.includes(String(e.id));
        return (
          <Press
            key={e.id}
            onPress={() => openEvent(e)}
            scaleTo={0.985}
            style={[styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
            accessibilityLabel={isAdded ? t("{title}, {date}, added to your calendar", { title: e.title, date: dateLabel(e.date) }) : `${e.title}, ${dateLabel(e.date)}`}
          >
            <DateStamp iso={e.date} size={46} tone={past ? "past" : e.date === today ? "today" : "plain"} />
            <View style={styles.grow}>
              <T v="headline" numberOfLines={2} color={past ? "ink2" : "ink"}>{e.title}</T>
              <T v="footnote" color="ink2" numberOfLines={1}>
                {[e.date === today ? t("Today") : formatDate(e.date, "weekday"), formatTime(e.start_time), e.location].filter(Boolean).join(" · ")}
              </T>
            </View>
            {isAdded ? <CalendarCheck size={20} color={c.tint} weight="duotone" /> : null}
          </Press>
        );
      })}
    </View>
  );
}

// Monday first, as Zambian calendars are.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function CalendarView({ events, sermons }: { events: ChurchEvent[]; sermons: Sermon[] }) {
  const { c } = useTheme();
  const { t, lang } = useLanguage();
  const { added } = useApp();
  const card = useCardStyle();
  const today = todayIso();
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [day, setDay] = useState(today);
  const weeks = monthGrid(cursor.y, cursor.m) as { iso: string; inMonth: boolean; day: number }[][];
  const dots = dotsFor({ events: events as never[], sermons: sermons as never[], added: added as never[] }) as Record<string, { event?: boolean; added?: boolean; sermon?: boolean }>;
  const monthName = formatDate(new Date(cursor.y, cursor.m, 1, 12), "monthYear", lang);
  const dayEvents = eventsOnDate(events, day) as ChurchEvent[];
  const daySermons = sermons.filter((s) => String(s.preached_at ?? "").slice(0, 10) === day);
  // Trim a sixth week that belongs wholly to the next month.
  const shown = weeks.filter((w, i) => i < 5 || w.some((d) => d.inMonth));

  const step = (by: number) => {
    haptic.select();
    setCursor(({ y, m }) => {
      const next = m + by;
      return { y: y + Math.floor(next / 12), m: ((next % 12) + 12) % 12 };
    });
  };

  return (
    <>
      <View style={[styles.pad]}>
        <View style={[card, styles.cal]}>
          <View style={styles.calHead}>
            <T v="title2" accessibilityRole="header">{monthName}</T>
            <View style={styles.calNav}>
              <Press onPress={() => step(-1)} accessibilityLabel={t("Previous month")} hitSlop={8} style={[styles.navBtn, { backgroundColor: c.sunken }]}>
                <CaretLeft size={18} color={c.ink} weight="bold" />
              </Press>
              <Press onPress={() => step(1)} accessibilityLabel={t("Next month")} hitSlop={8} style={[styles.navBtn, { backgroundColor: c.sunken }]}>
                <CaretRight size={18} color={c.ink} weight="bold" />
              </Press>
            </View>
          </View>
          <View style={styles.week}>
            {WEEK_ORDER.map((d) => (
              <T key={d} v="caption" color="ink3" center numberOfLines={1} style={styles.cell}>{weekdayShort(d, lang)}</T>
            ))}
          </View>
          {shown.map((week, w) => (
            <View key={w} style={styles.week}>
              {week.map((cell) => {
                const dot = dots[cell.iso];
                const on = cell.iso === day;
                const isToday = cell.iso === today;
                return (
                  <Press
                    key={cell.iso}
                    onPress={() => {
                      haptic.select();
                      setDay(cell.iso);
                    }}
                    scaleTo={0.9}
                    style={styles.cell}
                    accessibilityLabel={dayAria(cell.iso, dot)}
                    accessibilityState={{ selected: on }}
                  >
                    <View style={[styles.dayDisc, on && { backgroundColor: c.navy }]}>
                      <T
                        v="callout"
                        style={{
                          color: on ? "#FFFFFF" : isToday ? c.red : cell.inMonth ? c.ink : c.ink3,
                          fontFamily: isToday || on ? "HankenGrotesk_600SemiBold" : "HankenGrotesk_400Regular",
                        }}
                      >
                        {cell.day}
                      </T>
                    </View>
                    <View style={styles.dots}>
                      {dot?.event ? <View style={[styles.dot, { backgroundColor: dot.added ? c.tint : c.red }]} /> : null}
                      {dot?.sermon ? <View style={[styles.dot, { backgroundColor: c.ink3 }]} /> : null}
                    </View>
                  </Press>
                );
              })}
            </View>
          ))}
          <View style={styles.legend}>
            <Legend color={c.red} label={t("Event")} />
            <Legend color={c.tint} label={t("Added")} />
            <Legend color={c.ink3} label={t("Sermon")} />
          </View>
        </View>
      </View>

      <Animated.View key={day} entering={FadeIn.duration(200)} style={styles.pad}>
        <T v="label" color="ink2" style={styles.month}>
          {day === today ? t("Today") : formatDate(day, "dayMonth", lang)}
        </T>
        {dayEvents.length || daySermons.length ? (
          <View style={[card, styles.rows]}>
            {dayEvents.map((e, k) => (
              <Press
                key={`e${e.id}`}
                onPress={() => openEvent(e)}
                scaleTo={0.985}
                style={[styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={e.title}
              >
                <View style={[styles.bar, { backgroundColor: added.includes(String(e.id)) ? c.tint : c.red }]} />
                <View style={styles.grow}>
                  <T v="headline">{e.title}</T>
                  <T v="footnote" color="ink2">{[formatTime(e.start_time), e.location].filter(Boolean).join(" · ")}</T>
                </View>
                <CaretRight size={15} color={c.ink3} weight="bold" />
              </Press>
            ))}
            {daySermons.map((s, k) => (
              <Press
                key={`s${s.id}`}
                onPress={() => router.push({ pathname: "/sermon/[id]", params: { id: String(s.id) } })}
                scaleTo={0.985}
                style={[styles.row, (k > 0 || dayEvents.length > 0) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={t("Sermon: {title}", { title: s.title })}
              >
                <View style={[styles.bar, { backgroundColor: c.ink3 }]} />
                <View style={styles.grow}>
                  <T v="headline">{s.title}</T>
                  <T v="footnote" color="ink2">{[t("Sermon"), s.reference_verse].filter(Boolean).join(" · ")}</T>
                </View>
                <Play size={15} color={c.ink3} weight="fill" />
              </Press>
            ))}
          </View>
        ) : (
          <T v="callout" color="ink3" style={styles.quiet}>{t("Nothing on this day.")}</T>
        )}
      </Animated.View>
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <T v="caption" color="ink2">{label}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { paddingHorizontal: 16, marginBottom: 18 },
  note: { marginHorizontal: 16, marginBottom: 14 },
  pad: { paddingHorizontal: 16, marginBottom: 18 },
  month: { marginLeft: 4, marginBottom: 8 },
  quiet: { marginLeft: 4 },
  rows: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
  grow: { flex: 1, gap: 3 },
  cal: { padding: 14, paddingBottom: 12 },
  calHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 6, marginBottom: 10 },
  calNav: { flexDirection: "row", gap: 8 },
  navBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row" },
  cell: { flex: 1, alignItems: "center", paddingVertical: 3 },
  dayDisc: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dots: { flexDirection: "row", gap: 3, height: 6, marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  legend: { flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 10 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  bar: { width: 3, alignSelf: "stretch", borderRadius: 2 },
});
