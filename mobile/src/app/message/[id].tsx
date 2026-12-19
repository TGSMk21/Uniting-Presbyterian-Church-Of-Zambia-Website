// A daily message set for reading: Newsreader at a comfortable size, the verse set apart above it.
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { dateLabel, isFaved, messageFavItem } from "../../lib/favourites.js";
import { messageResource, messagesResource } from "../../lib/resources.js";
import { shareText } from "../../platform/share";
import { useApp } from "../../state/app";
import type { Message } from "../../state/types";
import { useResource } from "../../state/useResource";
import { Empty, HeartButton, Rise } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { ShareNetwork } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { useT } from "../../state/language";

export default function MessagePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { favs, toggleFav, profile } = useApp();
  const { c } = useTheme();
  const t = useT();
  const slug = profile.branchSlug;
  const entry = useResource<Message>(slug && id ? messageResource(slug, id) : null);
  const list = useResource<{ messages: Message[] }>(slug ? messagesResource(slug) : null);
  const fav = (favs.messages as { id: number; snapshot?: Message }[]).find((f) => String(f.id) === String(id))?.snapshot;
  const brief = list.data?.messages?.find((m) => String(m.id) === String(id));
  const full = typeof entry.data?.message === "string" ? entry.data : typeof fav?.message === "string" ? fav : null;
  const head = full ?? brief ?? fav ?? null;
  const paragraphs = full?.message ? full.message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : [];

  if (!head) {
    return (
      <Screen title={t("Daily message")} back>
        {entry.status === "loading" ? null : (
          <Empty
            title={t("This message isn't on this phone yet")}
            text={t("Connect to the internet to read it.")}
            action={t("Try again")}
            onAction={entry.refresh}
          />
        )}
      </Screen>
    );
  }

  return (
    <Screen
      title={head.title}
      back
      eyebrow={[t("Daily message"), dateLabel(head.date)].filter(Boolean).join(" · ")}
      right={
        full ? (
          <HeartButton
            on={isFaved(favs, "messages", full.id)}
            onToggle={() => toggleFav("messages", messageFavItem(full, slug))}
            label={t("Keep this message in favourites")}
          />
        ) : null
      }
      titleLines={4}
    >
      {full?.minister_name ? (
        <Rise i={0} style={styles.body}>
          <T v="subhead" color="ink2" style={styles.by}>{full.minister_name}</T>
        </Rise>
      ) : null}
      {full && (full.verse_text || full.reference_verse) ? (
        <Rise i={1} style={styles.body}>
          <View style={[styles.verse, { borderLeftColor: c.red }]}>
            {full.verse_text ? <T v="verse" selectable>{full.verse_text}</T> : null}
            {full.reference_verse ? <T v="label" color="ink2" style={styles.ref}>{full.reference_verse}</T> : null}
          </View>
        </Rise>
      ) : null}
      {full ? (
        <Rise i={2} style={styles.body}>
          {paragraphs.map((p, i) => (
            <T key={i} v="read" selectable style={styles.para}>{p}</T>
          ))}
          <View style={styles.end}>
            <View style={[styles.endRule, { backgroundColor: c.hairline }]} />
          </View>
          <Button
            label={t("Share this message")}
            kind="quiet"
            icon={<ShareNetwork size={18} color={c.tint} />}
            onPress={() =>
              void shareText({ title: full.title, text: [full.title, full.reference_verse, full.message].filter(Boolean).join("\n\n") })
            }
          />
        </Rise>
      ) : entry.status === "loading" ? (
        <View style={styles.body}>
          {[92, 100, 84, 60].map((w, i) => (
            <View key={i} style={[styles.skel, { width: `${w}%`, backgroundColor: c.sunken }]} />
          ))}
        </View>
      ) : (
        <View style={styles.body}>
          <Empty title={t("Not saved on this phone yet")} text={t("Connect to the internet to read this message.")} action={t("Try again")} onAction={entry.refresh} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 22, marginBottom: 22 },
  by: { marginTop: -10 },
  verse: { borderLeftWidth: 2, paddingLeft: 18, paddingVertical: 4, gap: 10 },
  ref: { letterSpacing: 1.4 },
  para: { marginBottom: 18 },
  end: { alignItems: "center", marginVertical: 12 },
  endRule: { width: 40, height: 1 },
  skel: { height: 16, borderRadius: 8, marginBottom: 14 },
});
