// Staff: the branch's sermons, newest first. Those from the branch's YouTube channel
// arrive by themselves; staff add others by their link, change the words, or hide one.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { dayLabel, sermonState, sermonsPath, zambiaParts, zambiaToday } from "../../lib/staffWords.js";
import { useStaff } from "../../state/staff";
import { useStaffBranch, useStaffList, type StaffSermon } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Card } from "../../ui/Card";
import { EyeSlash, Plus } from "../../ui/icons";
import { VideoPicture } from "../../ui/Media";
import { RoundButton, Screen } from "../../ui/Screen";
import { BranchSwitch, NoBranch, NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

// Sermons come from the branch's YouTube channel; adding one by its link is the backup.
const SYNC_ON =
  "New videos on your branch's YouTube channel arrive here by themselves within about 10 minutes, live services included. Use + only for a video that didn't, such as one on another channel.";
const SYNC_OFF =
  "Your branch's YouTube channel isn't linked yet, so its videos don't arrive by themselves. A national admin links it on the website's dashboard, under Branches. Until then, add videos with +.";

export default function StaffSermons() {
  const params = useLocalSearchParams<{ branch?: string }>();
  const staff = useStaff();
  const { branches, branch } = useStaffBranch(params.branch);
  const list = useStaffList<StaffSermon>(staff.status === "signed-in" && branch ? sermonsPath(branch.slug) : null);
  const { c } = useTheme();
  const today = zambiaToday();
  const add = () => branch && router.push({ pathname: "/staff/sermon", params: { branch: branch.slug } });

  if (staff.status !== "signed-in") return <Screen title="Sermons" back><NotSignedIn /></Screen>;
  if (!branch) return <Screen title="Sermons" back><NoBranch /></Screen>;

  return (
    <Screen
      title="Sermons"
      eyebrow={shortName(branch.name)}
      back
      onRefresh={list.refresh}
      right={<RoundButton onPress={add} label="Add a sermon"><Plus size={20} color={c.ink} weight="bold" /></RoundButton>}
    >
      <BranchSwitch branches={branches} branch={branch} onChange={(slug) => router.setParams({ branch: slug })} />
      {branch.youtube_linked === false ? (
        <View style={styles.pad}><Problem text={SYNC_OFF} /></View>
      ) : branch.youtube_linked ? (
        <View style={styles.pad}><T v="footnote" color="ink2">{SYNC_ON}</T></View>
      ) : null}
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((s) => {
            const state = sermonState(s);
            const when = zambiaParts(s.preached_at);
            const day = when ? dayLabel(when.day, today) : "";
            return (
              <Card
                key={s.id}
                onPress={() => router.push({ pathname: "/staff/sermon", params: { branch: branch.slug, id: String(s.id) } })}
                accessibilityLabel={[s.title, day, state.label, "Edit"].filter(Boolean).join(". ")}
                style={[styles.item, state.key === "hidden" && styles.faded]}
              >
                <VideoPicture videoId={s.video_id} duration={s.duration} live={s.is_live} radius={10} style={styles.picture} />
                <View style={styles.words}>
                  <T v="headline" numberOfLines={3}>{s.title}</T>
                  {day ? <T v="caption" color="ink2">{day}</T> : null}
                  {state.key === "hidden" ? (
                    <View style={styles.meta}>
                      <EyeSlash size={12} color={c.ink2} weight="bold" />
                      <T v="caption" color="ink2">{state.label}</T>
                    </View>
                  ) : null}
                </View>
              </Card>
            );
          })}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty
          title="No sermons yet"
          text={branch.youtube_linked === false ? "Add a video by its YouTube link with +." : "Videos from your branch's YouTube channel appear here by themselves."}
          action="Add a sermon"
          onAction={add}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 12, gap: 14, flexDirection: "row", alignItems: "flex-start" },
  picture: { width: 128 },
  words: { flex: 1, gap: 4, paddingTop: 2 },
  faded: { opacity: 0.6 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
});
