// Staff: work to prepare for meetings (T40). Yours to prepare, and work handed in to you to check
// for the meetings you organise.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { WORK_TABS, oneOf, workFor, workListPath, workTag } from "../../lib/workspace.js";
import { useStaff } from "../../state/staff";
import { useStaffList } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Card } from "../../ui/Card";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { NotInWorkspace, Tag } from "../../ui/WorkspaceParts";
import type { Work } from "./meeting";

type Tab = "mine" | "review";

export default function StaffWork() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const staff = useStaff();
  const tab = oneOf(params.tab, WORK_TABS) as Tab;
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const list = useStaffList<Work>(member ? workListPath(tab) : null);

  if (staff.status !== "signed-in") return <Screen title="Work to prepare" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Work to prepare" back><NotInWorkspace /></Screen>;

  return (
    <Screen title="Work to prepare" eyebrow="Workspace" back onRefresh={list.refresh}>
      <View style={styles.pad}>
        <Segmented<Tab>
          options={WORK_TABS.map((t) => ({ key: t.value as Tab, label: t.label }))}
          value={tab}
          onChange={(next) => router.setParams({ tab: next })}
        />
      </View>
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((work) => {
            const tag = tab === "review" ? { text: `Handed in by ${work.assignee?.name ?? "someone"}`, tone: "tint" } : workTag(work);
            return (
              <Card
                key={work.id}
                style={styles.item}
                onPress={() => router.push({ pathname: "/staff/work-item", params: { id: String(work.id), ...(tab === "review" ? { review: "1" } : {}) } })}
                accessibilityLabel={`${work.title}. ${tag.text}. Open`}
              >
                <Tag text={tag.text} tone={tag.tone} />
                <T v="title2">{work.title}</T>
                <T v="footnote" color="ink2">{workFor(work)}</T>
              </Card>
            );
          })}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty
          title={tab === "review" ? "Nothing to check" : "Nothing to prepare"}
          text={tab === "review"
            ? "When someone hands in work for a meeting you organise, it shows here for you to accept or send back."
            : "When you're asked to bring something to a meeting, such as minutes or a report, it shows here."}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 18, gap: 6 },
});
