// Staff: the branch's daily messages, latest day first: drafts to check (the AI's too),
// published ones, and those turned down.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { MESSAGE_FILTERS, dayLabel, messageState, messagesPath, zambiaToday } from "../../lib/staffWords.js";
import { useStaff } from "../../state/staff";
import { useStaffBranch, useStaffList, type StaffMessage } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Card } from "../../ui/Card";
import { CheckCircle, Plus, Sparkle } from "../../ui/icons";
import { RoundButton, Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { BranchSwitch, NoBranch, NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Filter = "" | "pending_review" | "published";

const EMPTY: Record<Filter, { title: string; text: string }> = {
  "": { title: "No daily messages yet", text: "Your branch's page and the app show the newest published message whose day has come." },
  pending_review: { title: "Nothing to check", text: "Drafts, yours and the AI's, wait here until someone publishes them." },
  published: { title: "Nothing published yet", text: "Publish a message and members see it from its day." },
};

export default function StaffMessages() {
  const params = useLocalSearchParams<{ branch?: string }>();
  const staff = useStaff();
  const { branches, branch } = useStaffBranch(params.branch);
  const [filter, setFilter] = useState<Filter>("");
  const list = useStaffList<StaffMessage>(staff.status === "signed-in" && branch ? messagesPath(branch.slug, null, filter) : null);
  const { c } = useTheme();
  const today = zambiaToday();
  const add = () => branch && router.push({ pathname: "/staff/message", params: { branch: branch.slug } });

  if (staff.status !== "signed-in") return <Screen title="Daily messages" back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title="Daily messages" back><NoBranch /></Screen>;

  return (
    <Screen
      title="Daily messages"
      eyebrow={shortName(branch.name)}
      back
      onRefresh={list.refresh}
      right={<RoundButton onPress={add} label="Write a daily message"><Plus size={20} color={c.ink} weight="bold" /></RoundButton>}
    >
      <BranchSwitch branches={branches} branch={branch} onChange={(slug) => router.setParams({ branch: slug })} />
      <View style={styles.pad}>
        <Segmented options={MESSAGE_FILTERS as { key: Filter; label: string }[]} value={filter} onChange={setFilter} />
      </View>
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((m) => {
            const state = messageState(m, today);
            const day = dayLabel(m.date, today);
            const settled = state.key === "published" && m.date < today;
            return (
              <Card
                key={m.id}
                onPress={() => router.push({ pathname: "/staff/message", params: { branch: branch.slug, id: String(m.id) } })}
                accessibilityLabel={[day, m.title, m.minister_name, state.label, "Open"].filter(Boolean).join(". ")}
                style={[styles.item, (state.key === "rejected" || settled) && styles.faded]}
              >
                <View style={styles.top}>
                  <T v="label" color={day === "Today" ? "red" : "ink2"}>{day}</T>
                  <View style={styles.meta}>
                    {state.key === "published" || state.key === "scheduled" ? <CheckCircle size={13} color={c.tint} weight="fill" /> : null}
                    {state.key === "draft" && m.ai_generated ? <Sparkle size={13} color={c.tint} weight="fill" /> : null}
                    <T v="caption" color={state.key === "draft" ? "tint" : "ink2"}>{state.label}</T>
                  </View>
                </View>
                <T v="title2">{m.title}</T>
                <T v="footnote" color="ink2" numberOfLines={2}>{m.message.replace(/\s+/g, " ").trim()}</T>
                {m.minister_name ? <T v="caption" color="ink3">From {m.minister_name}</T> : null}
              </Card>
            );
          })}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty title={EMPTY[filter].title} text={EMPTY[filter].text} action="Write a daily message" onAction={add} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 18, gap: 6 },
  faded: { opacity: 0.6 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  meta: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
});
