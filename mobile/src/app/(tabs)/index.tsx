// Today: the crest and motto, a plain greeting and the date, then only what the branch has
// for today. Nothing empty is shown as an empty box.
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { sortAnnouncements } from "../../lib/announcements.js";
import { eventsOnDate, formatTime, newEvents, todayIso } from "../../lib/events.js";
import { dateLabel, isFaved, messageFavItem, verseFavItem } from "../../lib/favourites.js";
import { partOfDay, pickGreetingSync } from "../../lib/greeting.js";
import { createHomeGreetingSession, pickHymnGreeting } from "../../lib/hymnGreeting.js";
import { followLinks, timeAgo } from "../../lib/home.js";
import { unreadOf } from "../../lib/marks.js";
import { announcementsResource, eventsResource, homeResource } from "../../lib/resources.js";
import { openLink } from "../../platform/links";
import { syncStorage } from "../../platform/prefs";
import { shareText } from "../../platform/share";
import { formatDate } from "../../lib/i18n/index.js";
import { useApp } from "../../state/app";
import { hymnbookLabel } from "../../state/hymnbooks";
import { useLanguage } from "../../state/language";
import { useVideoPlayer } from "../../state/player";
import type { ChurchEvent, HomeData, Notice, Verse } from "../../state/types";
import { useResource } from "../../state/useResource";
import { shortName } from "../../ui/BranchList";
import { DateStamp, EventsButton, HeartButton, Initial, Rise, SavedNote, SectionHead } from "../../ui/Bits";
import { Card } from "../../ui/Card";
import { Crest } from "../../ui/Crest";
import { ArrowRight, ArrowUpRight, Broadcast, CaretRight, FacebookLogo, ShareNetwork, WhatsappLogo, YoutubeLogo } from "../../ui/icons";
import { Emboss, VideoPicture } from "../../ui/Media";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { fonts } from "../../ui/tokens";

type Event = ChurchEvent;
type Home = HomeData;
type HymnStatement = { collection: string; number: number; text: string };

// Lives in memory for one app run: cold open shows the usual greeting; returning to Home
// from any other screen rotates to a fresh brief statement drawn from a hymn.
const homeGreetingSession = createHomeGreetingSession();

function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

export default function Today() {
  const { profile, branchName, favs, toggleFav, marks, seenEvents } = useApp();
  const { c } = useTheme();
  const { t, lang } = useLanguage();
  const { openVideoPlayer } = useVideoPlayer();
  const navigation = useNavigation();
  const now = useNow();
  const slug = profile.branchSlug;
  const home = useResource<Home>(slug ? homeResource(slug) : null);
  const notices = useResource<{ announcements: Notice[] }>(slug ? announcementsResource(slug) : null);
  const events = useResource<{ events: Event[] }>(slug ? eventsResource(slug) : null);
  const data = home.data;
  const part = partOfDay(now);
  // Chosen once per part of the day, so it never changes under the person's eyes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const greeting = useMemo(() => pickGreetingSync(now, profile.name, syncStorage as unknown as Storage), [part, profile.name, lang]);
  const [hymnLine, setHymnLine] = useState<HymnStatement | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (homeGreetingSession.onFocus() === "hymn") {
        setHymnLine(pickHymnGreeting(lang, syncStorage as unknown as Storage));
      }
      return () => {
        homeGreetingSession.onBlur(navigation.isFocused());
      };
    }, [lang, navigation]),
  );

  const today = data?.date ?? todayIso(now);
  const name = data?.branch?.name || branchName;

  const unread = useMemo(
    () => unreadOf(sortAnnouncements(notices.data?.announcements ?? []), marks).slice(0, 2) as Notice[],
    [notices.data, marks],
  );
  const fresh = newEvents(events.data?.events ?? [], seenEvents, todayIso(now)).length;
  const todays = eventsOnDate(data?.events ?? [], today) as Event[];
  const coming = (data?.events ?? []).filter((e) => e.date > today).slice(0, 3);
  const nothing = data && !data.verse && !data.daily_message && !data.sermons?.length && !data.events?.length && !data.live;

  let i = 0;
  return (
    <Screen
      title={t("Today")}
      tabbed
      onRefresh={() => Promise.all([home.refresh(), notices.refresh(), events.refresh()])}
      right={
        <>
          <EventsButton count={fresh} onPress={() => router.push("/events")} />
          <Initial name={profile.name} onPress={() => router.push("/you")} />
        </>
      }
      hero={
        <View style={styles.hero}>
          <Rise i={0}>
            <Crest height={52} />
          </Rise>
          <Rise i={1}>
            {hymnLine ? (
              <Press
                onPress={() =>
                  router.push({
                    pathname: "/hymn/[collection]/[id]",
                    params: { collection: hymnLine.collection, id: String(hymnLine.number) },
                  })
                }
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${hymnLine.text}. ${t(hymnbookLabel(hymnLine.collection))} ${hymnLine.number}`}
              >
                <T v="hero" center accessibilityRole="header" style={[styles.greeting, styles.hymnGreeting]}>
                  {`\u201C${hymnLine.text}\u201D`}
                </T>
                <T v="footnote" color="tint" center style={styles.hymnRef}>
                  {t(hymnbookLabel(hymnLine.collection))} · {hymnLine.number}
                </T>
              </Press>
            ) : (
              <>
                <T v="hero" center accessibilityRole="header" style={styles.greeting}>
                  {greeting.salutation.replace(/\.$/, "")}
                </T>
                {greeting.gloss ? <T v="footnote" color="ink3" center>{greeting.gloss}</T> : null}
              </>
            )}
            <T v="footnote" color="ink2" center style={styles.date}>
              {[formatDate(now, "dayMonth"), name ? shortName(name) : null]
                .filter(Boolean)
                .join(" · ")}
            </T>
          </Rise>
        </View>
      }
    >
      <SavedNote entry={home} onRetry={home.refresh} />

      {data?.live ? (
        <Rise i={++i} style={styles.block}>
          <Card
            onPress={() =>
              openVideoPlayer({
                videoId: data.live!.video_id,
                title: data.live!.title,
                isLive: true,
                ministerName: data.live!.minister_name,
                referenceVerse: data.live!.reference_verse,
                sermonId: data.live!.id != null ? String(data.live!.id) : undefined,
              })
            }
            style={styles.live}
            accessibilityLabel={`${t("Live now")}: ${data.live.title}`}
          >
            <View style={[styles.liveDot, { backgroundColor: c.red }]} />
            <View style={styles.grow}>
              <T v="label" color="red">{t("Live now")}</T>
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
              <T v="label" color="red">{t("Today at your branch")}</T>
              <T v="title2" numberOfLines={2}>
                {todays.length > 1 ? t("{title} and {count} more", { title: todays[0].title, count: todays.length - 1 }) : todays[0].title}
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
            accessibilityLabel={t("Daily message: {title}", { title: data.daily_message.title })}
          >
            <View style={styles.messageHead}>
              <T v="label" color="red">{t("Daily message")}</T>
              <HeartButton
                on={isFaved(favs, "messages", data.daily_message.id)}
                onToggle={() => toggleFav("messages", messageFavItem(data.daily_message, slug))}
                label={t("Keep this message in favourites")}
              />
            </View>
            <T v="title">{data.daily_message.title}</T>
            {data.daily_message.message ? (
              <T v="readSmall" color="ink2" numberOfLines={3} style={styles.excerpt}>{data.daily_message.message}</T>
            ) : null}
            <View style={styles.readOn}>
              <T v="subhead" color="tint">{t("Read today's message")}</T>
              <ArrowRight size={16} color={c.tint} />
            </View>
          </Card>
        </Rise>
      ) : null}

      {unread.length ? (
        <Rise i={++i} style={styles.block}>
          <SectionHead title={t("From your branch")} action={t("All notices")} onAction={() => router.push("/notices")} />
          <Card style={styles.notices}>
            {unread.map((n, k) => (
              <Press
                key={n.id}
                onPress={() => router.push({ pathname: "/notices", params: { open: String(n.id) } })}
                scaleTo={0.985}
                style={[styles.notice, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={t("New notice: {title}", { title: n.title })}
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


      {data?.sermons?.length ? (
        <Rise i={++i} style={styles.blockWide}>
          <View style={styles.shelfHead}>
            <SectionHead title={t("Latest sermons")} action={t("All sermons")} onAction={() => router.navigate("/sermons")} />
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
                accessibilityLabel={t("Sermon: {title}", { title: item.title })}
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
          <SectionHead title={t("Coming up")} action={t("All events")} onAction={() => router.push("/events")} />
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
            <T v="title2" center>{name ? t("Nothing from {branch} yet", { branch: shortName(name) }) : t("Nothing from your branch yet")}</T>
            <T v="callout" color="ink2" center>
              {t("Sermons, daily messages and events appear here as soon as your branch posts them.")}
            </T>
          </Card>
        </Rise>
      ) : null}

      {data && followLinks(data.links).length ? (
        <Rise i={++i} style={styles.block}>
          <FollowCard name={name} links={followLinks(data.links)} />
        </Rise>
      ) : null}

      {home.fetchedAt ? (
        <T v="caption" color="ink3" center style={styles.updated}>
          {home.source === "cache" ? `${t("Saved on this phone.")} ` : ""}{t("Updated {when}", { when: timeAgo(home.fetchedAt, now.getTime()) })}
        </T>
      ) : null}
    </Screen>
  );
}

// Asked once (T35): the phone can say when the branch is live and when it sends a notice. Either
// answer hides it; the switches stay under You.
const FOLLOW_ICONS = { whatsapp: WhatsappLogo, facebook: FacebookLogo, youtube: YoutubeLogo } as const;

// The branch's WhatsApp channel, Facebook page and YouTube channel (T33). They open in their
// own apps when the phone has them.
function FollowCard({ name, links }: { name: string; links: { key: string; label: string; url: string }[] }) {
  const { c } = useTheme();
  const { t } = useLanguage();
  return (
    <Card style={styles.follow}>
      <T v="label" color="red" style={styles.followHead}>{name ? t("Follow {branch}", { branch: shortName(name) }) : t("Follow your branch")}</T>
      {links.map((link, k) => {
        const Icon = FOLLOW_ICONS[link.key as keyof typeof FOLLOW_ICONS];
        return (
          <Press
            key={link.key}
            onPress={() => openLink(link.url)}
            accessibilityRole="link"
            accessibilityLabel={t("Open the branch's {link}", { link: t(link.label) })}
            style={[styles.followRow, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
          >
            <Icon size={22} color={c.ink2} weight="duotone" />
            <T v="headline" style={styles.grow}>{t(link.label)}</T>
            <ArrowUpRight size={18} color={c.ink3} />
          </Press>
        );
      })}
    </Card>
  );
}

function VerseCard({ verse, faved, onFav }: { verse: Verse; faved: boolean; onFav: () => void }) {
  const { c } = useTheme();
  const { t } = useLanguage();
  return (
    <View style={[styles.verse, { backgroundColor: c.deep }]} accessibilityLabel={t("Today's verse, {ref}", { ref: verse.ref })}>
      <Emboss height={150} style={styles.verseEmboss} opacity={0.07} />
      <T v="label" style={{ color: c.onDeep2 }}>{t("Today's verse")}</T>
      <T v="verse" style={[styles.verseText, { color: c.onDeep }]} selectable>{verse.text}</T>
      <View style={styles.verseFoot}>
        <T v="label" style={{ color: c.onDeep }}>{verse.ref}</T>
        <View style={styles.verseActions}>
          <Press
            onPress={() => void shareText({ title: verse.ref, text: `${verse.text}\n${verse.ref}` })}
            hitSlop={10}
            scaleTo={0.85}
            accessibilityLabel={t("Share this verse")}
            style={styles.verseAction}
          >
            <ShareNetwork size={21} color={c.onDeep2} />
          </Press>
          <HeartButton on={faved} onToggle={onFav} label={t("Keep this verse in favourites")} light />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", paddingTop: 8, paddingBottom: 12, gap: 22 },
  greeting: { paddingHorizontal: 8 },
  hymnGreeting: { fontFamily: fonts.displayItalic, fontSize: 26, lineHeight: 33, letterSpacing: -0.2, paddingHorizontal: 14 },
  hymnRef: { marginTop: 6 },
  date: { marginTop: 8 },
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
  shelf: { paddingHorizontal: 16, gap: 12 },
  shelfHead: { paddingHorizontal: 16 },
  sermon: { width: 264 },
  sermonTitle: { marginTop: 10, marginBottom: 2 },
  events: { overflow: "hidden" },
  event: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
  followHead: { paddingHorizontal: 14, marginBottom: 2 },
  follow: { paddingTop: 16, paddingHorizontal: 4, paddingBottom: 4 },
  followRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, paddingVertical: 14 },
  quiet: { padding: 28, gap: 8 },
  updated: { marginTop: 12 },
});

