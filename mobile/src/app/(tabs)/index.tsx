// Today: the crest and motto at the head of the page like an order of service, the greeting,
// then only what the branch has for today. Nothing empty is shown as an empty box.
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { sortAnnouncements } from "../../lib/announcements.js";
import { eventsOnDate, formatTime, todayIso } from "../../lib/events.js";
import { dateLabel, isFaved, messageFavItem, verseFavItem } from "../../lib/favourites.js";
import { partOfDay, pickGreetingSync } from "../../lib/greeting.js";
import { timeAgo } from "../../lib/home.js";
import { unreadOf } from "../../lib/marks.js";
import { announcementsResource, homeResource } from "../../lib/resources.js";
import { seasonLine } from "../../lib/season.js";
import { openVideo } from "../../platform/links";
import { syncStorage } from "../../platform/prefs";
import { shareText } from "../../platform/share";
import { useApp } from "../../state/app";
import type { ChurchEvent, HomeData, Notice, Verse } from "../../state/types";
import { useResource } from "../../state/useResource";
import { shortName } from "../../ui/BranchList";
import { DateStamp, HeartButton, Initial, Rise, SavedNote, SectionHead } from "../../ui/Bits";
import { Card } from "../../ui/Card";
import { Crest } from "../../ui/Crest";
import { ArrowRight, Broadcast, CaretRight, HandHeart, ShareNetwork } from "../../ui/icons";
import { Emboss, VideoPicture } from "../../ui/Media";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Event = ChurchEvent;
type Home = HomeData;

function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

export default function Today() {
  const { profile, branchName, favs, toggleFav, marks } = useApp();
  const { c } = useTheme();
  const now = useNow();
  const slug = profile.branchSlug;
  const home = useResource<Home>(slug ? homeResource(slug) : null);
  const notices = useResource<{ announcements: Notice[] }>(slug ? announcementsResource(slug) : null);
  const data = home.data;
  const part = partOfDay(now);
  // Chosen once per part of the day, so it never changes under the person's eyes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const greeting = useMemo(() => pickGreetingSync(now, profile.name, syncStorage as unknown as Storage), [part, profile.name]);
  const today = data?.date ?? todayIso(now);
  const name = data?.branch?.name || branchName;

  const unread = useMemo(
    () => unreadOf(sortAnnouncements(notices.data?.announcements ?? []), marks).slice(0, 2) as Notice[],
    [notices.data, marks],
  );
  const todays = eventsOnDate(data?.events ?? [], today) as Event[];
  const coming = (data?.events ?? []).filter((e) => e.date > today).slice(0, 3);
  const nothing = data && !data.verse && !data.daily_message && !data.sermons?.length && !data.events?.length && !data.live;

  let i = 0;
  return (
    <Screen
      title="Today"
      tabbed
      onRefresh={() => Promise.all([home.refresh(), notices.refresh()])}
      right={<Initial name={profile.name} onPress={() => router.push("/you")} />}
      hero={
        <View style={styles.hero}>
          <Rise i={0} style={styles.mast}>
            <Crest height={68} />
            {name ? <T v="label" color="ink2" center style={styles.branch}>{name}</T> : null}
          </Rise>
          <Rise i={1}>
            <View style={[styles.rule, { backgroundColor: c.red }]} />
            <T v="caption" color="ink2" center style={styles.date}>
              {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
              <T v="caption" color="red">{"   "}{seasonLine(now)}</T>
            </T>
            <T v="hero" center accessibilityRole="header" style={styles.greeting}>{greeting.salutation}</T>
            {greeting.gloss ? <T v="footnote" color="ink3" center>{greeting.gloss}</T> : null}
            <T v="quote" color="ink2" center style={styles.blessing}>{greeting.blessing}</T>
          </Rise>
        </View>
      }
    >
      <SavedNote entry={home} onRetry={home.refresh} />

      {data?.live ? (
        <Rise i={++i} style={styles.block}>
          <Card onPress={() => openVideo(data.live!.video_id)} style={styles.live} accessibilityLabel={`Live now: ${data.live.title}. Watch on YouTube`}>
            <View style={[styles.liveDot, { backgroundColor: c.red }]} />
            <View style={styles.grow}>
              <T v="label" color="red">Live now</T>
              <T v="headline" numberOfLines={2}>{data.live.title}</T>
            </View>
            <Broadcast size={22} color={c.red} />
          </Card>
        </Rise>
      ) : null}

      {data?.verse ? (
        <Rise i={++i} style={styles.block}>
          <VerseCard
            verse={data.verse}
            faved={isFaved(favs, "verses", `${slug}:${data.date}`)}
            onFav={() => toggleFav("verses", verseFavItem({ ...data.verse, date: data.date }, slug))}
          />
        </Rise>
      ) : null}

      {todays.length ? (
        <Rise i={++i} style={styles.block}>
          <Card onPress={() => router.push({ pathname: "/event/[id]", params: { id: String(todays[0].id) } })} style={styles.todayEvent}>
            <DateStamp iso={todays[0].date} tone="today" />
            <View style={styles.grow}>
              <T v="label" color="red">Today at your branch</T>
              <T v="title2" numberOfLines={2}>
                {todays[0].title}{todays.length > 1 ? ` and ${todays.length - 1} more` : ""}
              </T>
              <T v="footnote" color="ink2">
                {formatTime(todays[0].start_time)}{todays[0].location ? ` · ${todays[0].location}` : ""}
              </T>
            </View>
            <CaretRight size={16} color={c.ink3} weight="bold" />
          </Card>
        </Rise>
      ) : null}

      {data?.daily_message ? (
        <Rise i={++i} style={styles.block}>
          <Card
            onPress={() => router.push({ pathname: "/message/[id]", params: { id: String(data.daily_message!.id) } })}
            style={styles.message}
            accessibilityLabel={`Daily message: ${data.daily_message.title}`}
          >
            <View style={styles.messageHead}>
              <T v="label" color="red">Daily message</T>
              <HeartButton
                on={isFaved(favs, "messages", data.daily_message.id)}
                onToggle={() => toggleFav("messages", messageFavItem(data.daily_message, slug))}
                label="Keep this message in favourites"
              />
            </View>
            <T v="title">{data.daily_message.title}</T>
            {data.daily_message.message ? (
              <T v="readSmall" color="ink2" numberOfLines={3} style={styles.excerpt}>{data.daily_message.message}</T>
            ) : null}
            <View style={styles.readOn}>
              <T v="subhead" color="tint">Read today's message</T>
              <ArrowRight size={16} color={c.tint} />
            </View>
          </Card>
        </Rise>
      ) : null}

      {unread.length ? (
        <Rise i={++i} style={styles.block}>
          <SectionHead title="From your branch" action="All notices" onAction={() => router.push("/notices")} />
          <Card style={styles.notices}>
            {unread.map((n, k) => (
              <Press
                key={n.id}
                onPress={() => router.push({ pathname: "/notices", params: { open: String(n.id) } })}
                scaleTo={0.985}
                style={[styles.notice, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={`New notice: ${n.title}`}
              >
                <View style={[styles.unread, { backgroundColor: c.red }]} />
                <View style={styles.grow}>
                  <T v="headline" numberOfLines={1}>{n.title}</T>
                  <T v="footnote" color="ink2" numberOfLines={2}>{n.body}</T>
                </View>
              </Press>
            ))}
          </Card>
        </Rise>
      ) : null}

      <Rise i={++i} style={styles.block}>
        <Card onPress={() => router.push("/give")} style={styles.give} accessibilityLabel="Give with Mobile Money">
          <View style={[styles.giveIcon, { backgroundColor: c.sunken }]}>
            <HandHeart size={24} color={c.ink} weight="duotone" />
          </View>
          <View style={styles.grow}>
            <T v="headline">Give with Mobile Money</T>
            <T v="footnote" color="ink2">Your tithe or offering, straight to {name ? shortName(name) : "your branch"}.</T>
          </View>
          <CaretRight size={16} color={c.ink3} weight="bold" />
        </Card>
      </Rise>

      {data?.sermons?.length ? (
        <Rise i={++i} style={styles.blockWide}>
          <View style={styles.shelfHead}>
            <SectionHead title="Latest sermons" action="All sermons" onAction={() => router.navigate("/sermons")} />
          </View>
          <FlatList
            horizontal
            data={data.sermons}
            keyExtractor={(s) => String(s.id)}
            showsHorizontalScrollIndicator={false}
            snapToInterval={276}
            decelerationRate="fast"
            contentContainerStyle={styles.shelf}
            renderItem={({ item }) => (
              <Press
                onPress={() => router.push({ pathname: "/sermon/[id]", params: { id: String(item.id) } })}
                scaleTo={0.97}
                style={styles.sermon}
                accessibilityLabel={`Sermon: ${item.title}`}
              >
                <VideoPicture videoId={item.video_id} duration={item.duration} />
                <T v="headline" numberOfLines={2} style={styles.sermonTitle}>{item.title}</T>
                <T v="footnote" color="ink2" numberOfLines={1}>
                  {[dateLabel(item.preached_at), item.reference_verse].filter(Boolean).join(" · ")}
                </T>
              </Press>
            )}
          />
        </Rise>
      ) : null}

      {coming.length ? (
        <Rise i={++i} style={styles.block}>
          <SectionHead title="Coming up" action="All events" onAction={() => router.navigate("/events")} />
          <Card style={styles.events}>
            {coming.map((e, k) => (
              <Press
                key={e.id}
                onPress={() => router.push({ pathname: "/event/[id]", params: { id: String(e.id) } })}
                scaleTo={0.985}
                style={[styles.event, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={`${e.title}, ${dateLabel(e.date)}`}
              >
                <DateStamp iso={e.date} size={46} />
                <View style={styles.grow}>
                  <T v="headline" numberOfLines={2}>{e.title}</T>
                  <T v="footnote" color="ink2" numberOfLines={1}>
                    {formatTime(e.start_time)}{e.location ? ` · ${e.location}` : ""}
                  </T>
                </View>
              </Press>
            ))}
          </Card>
        </Rise>
      ) : null}

      {nothing ? (
        <Rise i={++i} style={styles.block}>
          <Card style={styles.quiet}>
            <T v="title2" center>Nothing from {name ? shortName(name) : "your branch"} yet</T>
            <T v="callout" color="ink2" center>
              Sermons, daily messages and events appear here as soon as your branch posts them.
            </T>
          </Card>
        </Rise>
      ) : null}

      {home.fetchedAt ? (
        <T v="caption" color="ink3" center style={styles.updated}>
          {home.source === "cache" ? "Saved on this phone. " : ""}Updated {timeAgo(home.fetchedAt, now.getTime())}
        </T>
      ) : null}
    </Screen>
  );
}

function VerseCard({ verse, faved, onFav }: { verse: Verse; faved: boolean; onFav: () => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.verse, { backgroundColor: c.deep }]} accessibilityLabel={`Today's verse, ${verse.ref}`}>
      <Emboss height={150} style={styles.verseEmboss} opacity={0.07} />
      <T v="label" style={{ color: c.onDeep2 }}>Today's verse</T>
      <T v="verse" style={[styles.verseText, { color: c.onDeep }]} selectable>{verse.text}</T>
      <View style={styles.verseFoot}>
        <T v="label" style={{ color: c.onDeep, letterSpacing: 1.4 }}>{verse.ref}</T>
        <View style={styles.verseActions}>
          <Press
            onPress={() => void shareText({ title: verse.ref, text: `${verse.text}\n${verse.ref}` })}
            hitSlop={10}
            scaleTo={0.85}
            accessibilityLabel="Share this verse"
            style={styles.verseAction}
          >
            <ShareNetwork size={21} color={c.onDeep2} />
          </Press>
          <HeartButton on={faved} onToggle={onFav} label="Keep this verse in favourites" light />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", paddingTop: 4 },
  mast: { alignItems: "center" },
  branch: { marginTop: 14, letterSpacing: 2 },
  rule: { width: 28, height: 2, borderRadius: 1, alignSelf: "center", marginTop: 22, marginBottom: 18 },
  date: { marginBottom: 10, letterSpacing: 0.4 },
  greeting: { paddingHorizontal: 8 },
  blessing: { marginTop: 10, paddingHorizontal: 16 },
  block: { paddingHorizontal: 16, marginBottom: 16 },
  blockWide: { marginBottom: 20, marginTop: 8 },
  grow: { flex: 1, gap: 3 },
  live: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18 },
  liveDot: { width: 10, height: 10, borderRadius: 5 },
  verse: { borderRadius: 24, padding: 24, paddingTop: 22, overflow: "hidden", gap: 14 },
  verseEmboss: { right: 18, top: 18 },
  verseText: { marginTop: 2 },
  verseFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  verseActions: { flexDirection: "row", alignItems: "center", gap: 14 },
  verseAction: { padding: 4 },
  todayEvent: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16 },
  message: { padding: 22, gap: 8 },
  messageHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: -2 },
  excerpt: { marginTop: 2 },
  readOn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  notices: { overflow: "hidden" },
  notice: { flexDirection: "row", gap: 12, padding: 16, alignItems: "flex-start" },
  unread: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  give: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  giveIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  shelf: { paddingHorizontal: 16, gap: 12 },
  shelfHead: { paddingHorizontal: 16 },
  sermon: { width: 264 },
  sermonTitle: { marginTop: 10, marginBottom: 2 },
  events: { overflow: "hidden" },
  event: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
  quiet: { padding: 28, gap: 8 },
  updated: { marginTop: 12 },
});

