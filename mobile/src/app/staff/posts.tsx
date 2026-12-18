// Staff: posts for Facebook and WhatsApp, in four lists as on the website's dashboard.
// Drafts are made by themselves from new notices, events, sermons, daily messages and live
// services; the minister approves; then whoever planned it posts it and marks where it went.
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { EMPTY, TABS, listPath, postSummary, stageLabel, tabOf } from "../../lib/socialPosts.js";
import { useStaff } from "../../state/staff";
import { useStaffList } from "../../state/staffContent";
import { usePostPlace, type SocialPost } from "../../state/socialPosts";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { shortName } from "../../ui/BranchList";
import { Card } from "../../ui/Card";
import { Plus } from "../../ui/icons";
import { RoundButton, Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { BranchSwitch, NotSignedIn, Problem } from "../../ui/StaffParts";
import { StageTag } from "../../ui/PostParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";

type Tab = "drafts" | "waiting" | "approved" | "posted";

export default function StaffPosts() {
  const params = useLocalSearchParams<{ scope?: string; tab?: string }>();
  const staff = useStaff();
  const { places, place } = usePostPlace(params.scope);
  const tab = tabOf(params.tab) as Tab;
  const list = useStaffList<SocialPost>(staff.status === "signed-in" && place ? listPath(place.slug, tab) : null);
  const { c } = useTheme();
  const add = () => place && router.push({ pathname: "/staff/post-edit", params: { scope: place.slug } });

  if (staff.status !== "signed-in") return <Screen title="Social posts" back><NotSignedIn /></Screen>;
  if (!place) {
    return (
      <Screen title="Social posts" back>
        <Empty title="No posts to look after" text="Content editors, the media team and ministers look after their branch's posts." />
      </Screen>
    );
  }

  return (
    <Screen
      title="Social posts"
      eyebrow={shortName(place.name)}
      back
      onRefresh={list.refresh}
      right={<RoundButton onPress={add} label="Write a post"><Plus size={20} color={c.ink} weight="bold" /></RoundButton>}
    >
      <BranchSwitch branches={places} branch={place} onChange={(slug) => router.setParams({ scope: slug })} />
      <View style={styles.pad}>
        <Segmented<Tab>
          options={TABS.map((t) => ({ key: t.value as Tab, label: t.label }))}
          value={tab}
          onChange={(next) => router.setParams({ tab: next })}
        />
      </View>
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((p) => {
            const stage = stageLabel(p.stage);
            return (
              <Card
                key={p.id}
                onPress={() => router.push({ pathname: "/staff/post", params: { scope: place.slug, id: String(p.id) } })}
                accessibilityLabel={`${p.title}. ${stage.text}. Open`}
                style={styles.item}
              >
                <StageTag stage={p.stage} />
                <T v="title2">{p.title}</T>
                <T v="footnote" color="ink2" numberOfLines={2}>{postSummary(p)}</T>
              </Card>
            );
          })}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : (
        <Empty title="Nothing here" text={EMPTY[tab]} action={tab === "drafts" ? "Write a post" : undefined} onAction={tab === "drafts" ? add : undefined} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 18, gap: 6 },
});
