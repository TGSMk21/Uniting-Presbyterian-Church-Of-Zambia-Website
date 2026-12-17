// Staff: the branch's events, coming ones first (soonest at the top), then past ones.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { splitEvents, todayIso } from "../../lib/events.js";
import { eventsPath, hhmm } from "../../lib/staffContent.js";
import { useStaff } from "../../state/staff";
import { useStaffBranch, useStaffList, type StaffEvent } from "../../state/staffContent";
import { DateStamp, Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Card } from "../../ui/Card";
import { Images, Plus } from "../../ui/icons";
import { RoundButton, Screen } from "../../ui/Screen";
import { BranchSwitch, NoBranch, NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

export default function StaffEvents() {
  const params = useLocalSearchParams<{ branch?: string }>();
  const staff = useStaff();
  const { branches, branch } = useStaffBranch(params.branch);
  const list = useStaffList<StaffEvent>(staff.status === "signed-in" && branch ? eventsPath(branch.slug) : null);
  const { c } = useTheme();
  const today = todayIso();
  const add = () => branch && router.push({ pathname: "/staff/event", params: { branch: branch.slug } });

  if (staff.status !== "signed-in") return <Screen title="Events" back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title="Events" back><NoBranch /></Screen>;

  const { upcoming, past } = splitEvents(list.rows, today) as { upcoming: StaffEvent[]; past: StaffEvent[] };
  const open = (e: StaffEvent) => router.push({ pathname: "/staff/event", params: { branch: branch.slug, id: String(e.id) } });
  const item = (e: StaffEvent, faded: boolean) => (
    <Card key={e.id} onPress={() => open(e)} accessibilityLabel={`${e.title}, ${e.date}. Edit`} style={[styles.item, faded && styles.faded]}>
      <DateStamp iso={e.date} tone={e.date === today ? "today" : "plain"} size={48} />
      <View style={styles.grow}>
        <T v="title2" numberOfLines={2}>{e.title}</T>
        <T v="footnote" color="ink2" numberOfLines={1}>{`${hhmm(e.start_time)} to ${hhmm(e.end_time)}, ${e.location}`}</T>
        {e.photos?.length ? (
          <View style={styles.photos}>
            <Images size={14} color={c.ink3} />
            <T v="caption" color="ink3">{e.photos.length === 1 ? "1 photo" : `${e.photos.length} photos`}</T>
          </View>
        ) : null}
      </View>
    </Card>
  );

  return (
    <Screen
      title="Events"
      eyebrow={shortName(branch.name)}
      back
      onRefresh={list.refresh}
      right={<RoundButton onPress={add} label="Add an event"><Plus size={20} color={c.ink} weight="bold" /></RoundButton>}
    >
      <BranchSwitch branches={branches} branch={branch} onChange={(slug) => router.setParams({ branch: slug })} />
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {upcoming.length ? <T v="label" color="ink2" style={styles.head}>Coming up</T> : null}
          {upcoming.map((e) => item(e, false))}
          {past.length ? <T v="label" color="ink2" style={[styles.head, upcoming.length ? styles.gap : null]}>Past</T> : null}
          {past.map((e) => item(e, true))}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty title="No events yet" text="Events show on your branch's page and in the app's calendar." action="Add an event" onAction={add} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  head: { marginLeft: 4 },
  gap: { marginTop: 12 },
  item: { padding: 16, flexDirection: "row", gap: 14, alignItems: "center" },
  faded: { opacity: 0.6 },
  grow: { flex: 1, gap: 4 },
  photos: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
});
