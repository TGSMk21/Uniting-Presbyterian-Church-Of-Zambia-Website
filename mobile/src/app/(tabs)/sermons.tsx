// Sermons and hymns: sermons, daily messages and the hymnbooks, one choice at a time. The
// newest sermon leads as a large picture, the rest follow as rows. Daily messages read like an
// index of short readings, with a search. Hymns shows the three hymnbooks.
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { filterMessages } from "../../lib/content.js";
import { formatDuration } from "../../lib/events.js";
import { dateLabel, isFaved, sermonFavItem } from "../../lib/favourites.js";
import { formatDate } from "../../lib/i18n/index.js";
import { hymnCollectionsResource, messagesResource, sermonsResource } from "../../lib/resources.js";
import { useApp } from "../../state/app";
import { useLanguage, useT } from "../../state/language";
import type { HymnCollection, Message, Sermon } from "../../state/types";
import { useResource } from "../../state/useResource";
import { Empty, HeartButton, Rise, SavedNote } from "../../ui/Bits";
import { useCardStyle } from "../../ui/Card";
import { Field } from "../../ui/Field";
import { HymnShelf } from "../../ui/HymnShelf";
import { CaretRight, MagnifyingGlass } from "../../ui/icons";
import { VideoPicture } from "../../ui/Media";
import { Press } from "../../ui/Press";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type View_ = "sermons" | "messages" | "hymns";

const shortDate = (iso: string) => formatDate(String(iso).slice(0, 10), "short");

export default function Sermons() {
  const { profile } = useApp();
  const { t } = useLanguage();
  const { view: requestedView } = useLocalSearchParams<{ view?: string }>();
  const slug = profile.branchSlug;
  const paramView: View_ | null =
    requestedView === "hymns" || requestedView === "messages" || requestedView === "sermons" ? requestedView : null;
  const [picked, setPicked] = useState<View_>("sermons");
  const view: View_ = paramView ?? picked;
  const chooseView = (next: View_) => {
    setPicked(next);
    if (requestedView) router.setParams({ view: undefined });
  };
  const sermons = useResource<{ sermons: Sermon[] }>(slug ? sermonsResource(slug) : null);
  const messages = useResource<{ messages: Message[] }>(slug ? messagesResource(slug) : null);
  const collections = useResource<{ collections: HymnCollection[] }>(hymnCollectionsResource());
  const refresh = { sermons: sermons.refresh, messages: messages.refresh, hymns: collections.refresh }[view];

  return (
    <Screen title={t("Sermons and hymns")} tabbed onRefresh={() => refresh()}>
      <View style={styles.switch}>
        <Segmented
          options={[
            { key: "sermons", label: t("Sermons") },
            { key: "messages", label: t("Messages") },
            { key: "hymns", label: t("Hymns") },
          ]}
          value={view}
          onChange={chooseView}
        />
      </View>
      {view === "sermons" ? <SermonList entry={sermons} /> : null}
      {view === "messages" ? <MessageList entry={messages} /> : null}
      {view === "hymns" ? <HymnShelf collections={collections} /> : null}
    </Screen>
  );
}

function SermonList({ entry }: { entry: ReturnType<typeof useResource<{ sermons: Sermon[] }>> }) {
  const { favs, toggleFav, profile } = useApp();
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const list = entry.data?.sermons ?? [];
  if (!list.length) {
    if (entry.status === "loading") return <Skeleton />;
    return (
      <>
        <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />
        <Empty title={t("No sermons yet")} text={t("When your branch puts a sermon on YouTube, it appears here.")} />
      </>
    );
  }
  const [lead, ...rest] = list;
  const open = (s: Sermon) => router.push({ pathname: "/sermon/[id]", params: { id: String(s.id) } });
  return (
    <>
      <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />
      <Rise i={0} style={styles.pad}>
        <Press onPress={() => open(lead)} scaleTo={0.98} style={[card, styles.lead]} accessibilityLabel={t("Latest sermon: {title}", { title: lead.title })}>
          <VideoPicture videoId={lead.video_id} duration={lead.duration} live={lead.is_live} radius={0} big />
          <View style={styles.leadBody}>
            <View style={styles.leadHead}>
              <T v="label" color={lead.is_live ? "red" : "ink2"}>{lead.is_live ? t("Live now") : t("Latest")}</T>
              <HeartButton
                on={isFaved(favs, "sermons", lead.id)}
                onToggle={() => toggleFav("sermons", sermonFavItem(lead, profile.branchSlug))}
                label={t("Keep this sermon in favourites")}
              />
            </View>
            <T v="title">{lead.title}</T>
            {lead.minister_name ? <T v="subhead" color="ink">{lead.minister_name}</T> : null}
            <T v="footnote" color="ink2">{[dateLabel(lead.preached_at), lead.reference_verse].filter(Boolean).join(" · ")}</T>
          </View>
        </Press>
      </Rise>
      {rest.length ? (
        <Rise i={1} style={styles.pad}>
          <T v="label" color="ink2" style={styles.groupTitle}>{t("Earlier")}</T>
          <View style={[card, styles.rows]}>
            {rest.map((s, k) => (
              <Press
                key={s.id}
                onPress={() => open(s)}
                scaleTo={0.985}
                style={[styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={`${s.title}, ${dateLabel(s.preached_at)}`}
              >
                <VideoPicture videoId={s.video_id} live={s.is_live} radius={10} style={styles.thumb} />
                <View style={styles.grow}>
                  <T v="headline" numberOfLines={2}>{s.title}</T>
                  <T v="footnote" color="ink2" numberOfLines={1}>
                    {[shortDate(s.preached_at), formatDuration(s.duration), s.reference_verse].filter(Boolean).join(" · ")}
                  </T>
                </View>
              </Press>
            ))}
          </View>
        </Rise>
      ) : null}
    </>
  );
}

function MessageList({ entry }: { entry: ReturnType<typeof useResource<{ messages: Message[] }>> }) {
  const { c } = useTheme();
  const t = useT();
  const card = useCardStyle();
  const [q, setQ] = useState("");
  const all = useMemo(() => entry.data?.messages ?? [], [entry.data]);
  const shown = useMemo(() => filterMessages(all, q) as Message[], [all, q]);
  if (!all.length) {
    if (entry.status === "loading") return <Skeleton />;
    return (
      <>
        <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />
        <Empty title={t("No daily messages yet")} text={t("Your minister's daily messages appear here, one for each day.")} />
      </>
    );
  }
  return (
    <>
      <SavedNote entry={entry} onRetry={entry.refresh} style={styles.note} />
      <View style={styles.pad}>
        <Field
          value={q}
          onChangeText={setQ}
          placeholder={t("Search by title or verse")}
          icon={<MagnifyingGlass size={18} color={c.ink3} />}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={t("Search daily messages")}
        />
      </View>
      {shown.length ? (
        <Rise i={0} style={styles.pad}>
          <View style={[card, styles.rows]}>
            {shown.map((m, k) => (
              <Press
                key={m.id}
                onPress={() => router.push({ pathname: "/message/[id]", params: { id: String(m.id) } })}
                scaleTo={0.985}
                style={[styles.msg, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}
                accessibilityLabel={`${m.title}, ${dateLabel(m.date)}`}
              >
                <View style={styles.msgDate}>
                  <T v="caption" color="red">{shortDate(m.date).toUpperCase()}</T>
                </View>
                <View style={styles.grow}>
                  <T v="title2" numberOfLines={2}>{m.title}</T>
                  {m.reference_verse ? <T v="footnote" color="ink2">{m.reference_verse}</T> : null}
                </View>
                <CaretRight size={15} color={c.ink3} weight="bold" />
              </Press>
            ))}
          </View>
        </Rise>
      ) : (
        <T v="callout" color="ink2" center style={styles.noMatch}>{t("No messages match \"{search}\".", { search: q.trim() })}</T>
      )}
    </>
  );
}

function Skeleton() {
  const { c } = useTheme();
  const t = useT();
  return (
    <View style={styles.pad} accessibilityLabel={t("Loading")}>
      <View style={[styles.skelLead, { backgroundColor: c.sunken }]} />
      <View style={[styles.skelLine, { backgroundColor: c.sunken, width: "70%" }]} />
      <View style={[styles.skelLine, { backgroundColor: c.sunken, width: "45%" }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { paddingHorizontal: 16, marginBottom: 18 },
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  note: { marginHorizontal: 16, marginBottom: 14 },
  lead: { overflow: "hidden" },
  leadBody: { padding: 18, paddingTop: 14, gap: 6 },
  leadHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  groupTitle: { marginLeft: 4, marginBottom: 8, marginTop: 6 },
  rows: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 12 },
  thumb: { width: 112 },
  grow: { flex: 1, gap: 3 },
  msg: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 16 },
  msgDate: { width: 52 },
  noMatch: { marginTop: 24, paddingHorizontal: 32 },
  skelLead: { aspectRatio: 16 / 9, borderRadius: 20, marginBottom: 16 },
  skelLine: { height: 14, borderRadius: 7, marginBottom: 10 },
});
