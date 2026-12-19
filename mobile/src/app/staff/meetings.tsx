// Staff: the meetings this person is invited to (T40), coming up or past. Planning a meeting is on
// the website's dashboard.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { MEETING_TABS, meetingTag, meetingWhen, meetingWhere, meetingsListPath, oneOf } from "../../lib/workspace.js";
import { useTheme } from "../../ui/theme";
import { Repeat } from "../../ui/icons";
import { useStaff } from "../../state/staff";
import { useStaffList } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { NotInWorkspace, Tag } from "../../ui/WorkspaceParts";
import type { MeetingSummary } from "./workspace";

type Tab = "coming" | "past";

export default function StaffMeetings() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const staff = useStaff();
  const tab = oneOf(params.tab, MEETING_TABS) as Tab;
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const list = useStaffList<MeetingSummary>(member ? meetingsListPath(tab) : null);
  const { c } = useTheme();

  if (staff.status !== "signed-in") return <Screen title="Meetings" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Meetings" back><NotInWorkspace /></Screen>;

  return (
    <Screen title="Meetings" eyebrow="Workspace" back onRefresh={list.refresh}>
      <View style={styles.pad}>
        <Segmented<Tab>
          options={MEETING_TABS.map((t) => ({ key: t.value as Tab, label: t.label }))}
          value={tab}
          onChange={(next) => router.setParams({ tab: next })}
        />
      </View>
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((m) => {
            const tag = meetingTag(m);
            const when = meetingWhen(m);
            return (
              <Card
                key={m.id}
                style={styles.item}
                onPress={() => router.push({ pathname: "/staff/meeting", params: { id: String(m.id) } })}
                accessibilityLabel={`${m.title}, ${when}${m.repeats ? `, ${m.repeats}` : ""}${tag ? `, ${tag.text}` : ""}. Open`}
              >
                {tag ? <Tag text={tag.text} tone={tag.tone} /> : null}
                <T v="title2">{m.title}</T>
                <T v="footnote" color="ink2">{[when, meetingWhere(m)].filter(Boolean).join(". ")}</T>
                {m.repeats ? (
                  <View style={styles.repeats}>
                    <Repeat size={14} color={c.ink3} weight="bold" />
                    <T v="footnote" color="ink3">{m.repeats}</T>
                  </View>
                ) : null}
              </Card>
            );
          })}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty
          title={tab === "past" ? "No past meetings" : "No meetings coming up"}
          text={tab === "past" ? "Meetings you were invited to show here once they have started." : "When you're invited to a meeting, it shows here and you can answer from your phone."}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 18, gap: 6 },
  repeats: { flexDirection: "row", alignItems: "center", gap: 6 },
});
