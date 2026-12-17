// Staff: the branch's notices, newest first, with where each stands for members today.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { todayIso } from "../../lib/events.js";
import { noticeState, noticesPath } from "../../lib/staffContent.js";
import { useStaff } from "../../state/staff";
import { useStaffBranch, useStaffList, type StaffNotice } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Card } from "../../ui/Card";
import { Plus, PushPin } from "../../ui/icons";
import { RoundButton, Screen } from "../../ui/Screen";
import { BranchSwitch, NoBranch, NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

export default function StaffNotices() {
  const params = useLocalSearchParams<{ branch?: string }>();
  const staff = useStaff();
  const { branches, branch } = useStaffBranch(params.branch);
  const list = useStaffList<StaffNotice>(staff.status === "signed-in" && branch ? noticesPath(branch.slug) : null);
  const { c } = useTheme();
  const today = todayIso();
  const add = () => branch && router.push({ pathname: "/staff/notice", params: { branch: branch.slug } });

  if (staff.status !== "signed-in") return <Screen title="Notices" back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title="Notices" back><NoBranch /></Screen>;

  return (
    <Screen
      title="Notices"
      eyebrow={shortName(branch.name)}
      back
      onRefresh={list.refresh}
      right={<RoundButton onPress={add} label="Write a notice"><Plus size={20} color={c.ink} weight="bold" /></RoundButton>}
    >
      <BranchSwitch branches={branches} branch={branch} onChange={(slug) => router.setParams({ branch: slug })} />
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((n) => {
            const state = noticeState(n, today);
            return (
              <Card
                key={n.id}
                onPress={() => router.push({ pathname: "/staff/notice", params: { branch: branch.slug, id: String(n.id) } })}
                accessibilityLabel={`${n.title}. ${state.label}. Edit`}
                style={[styles.item, state.key === "ended" && styles.faded]}
              >
                <View style={styles.meta}>
                  {state.key === "pinned" ? <PushPin size={12} color={c.red} weight="fill" /> : null}
                  <T v="caption" color={state.key === "pinned" ? "red" : "ink2"}>{state.label}</T>
                </View>
                <T v="title2">{n.title}</T>
                <T v="footnote" color="ink2" numberOfLines={2}>{n.body.replace(/\s+/g, " ").trim()}</T>
              </Card>
            );
          })}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty title="No notices yet" text="Notices show on your branch's page and in the app." action="Write a notice" onAction={add} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 18, gap: 6 },
  faded: { opacity: 0.6 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
});
