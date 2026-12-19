// Staff: documents in the workspace (T40), shared with this person or their own, with a search.
// Adding and sharing documents are on the website's dashboard.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { DOCUMENT_TABS, documentKind, documentLine, documentsListPath, oneOf } from "../../lib/workspace.js";
import { useStaff } from "../../state/staff";
import { useStaffList } from "../../state/staffContent";
import { Empty } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Field } from "../../ui/Field";
import { MagnifyingGlass } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { NotInWorkspace, Tag } from "../../ui/WorkspaceParts";

type Tab = "shared" | "mine";
export type DocumentRow = {
  id: number; title: string; kind: string; owner: string; updated_at: string; version: number; file_type: string;
  is_mine: boolean; seen: boolean; shared_with: string[];
};

export default function StaffDocuments() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const staff = useStaff();
  const { c } = useTheme();
  const tab = oneOf(params.tab, DOCUMENT_TABS) as Tab;
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const list = useStaffList<DocumentRow>(member ? documentsListPath(tab, query) : null);

  // Searches once typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), 350);
    return () => clearTimeout(timer);
  }, [typed]);

  if (staff.status !== "signed-in") return <Screen title="Documents" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Documents" back><NotInWorkspace /></Screen>;

  return (
    <Screen title="Documents" eyebrow="Workspace" back onRefresh={list.refresh}>
      <View style={styles.pad}>
        <Segmented<Tab>
          options={DOCUMENT_TABS.map((t) => ({ key: t.value as Tab, label: t.label }))}
          value={tab}
          onChange={(next) => router.setParams({ tab: next })}
        />
        <Field
          value={typed}
          onChangeText={setTyped}
          placeholder="Search by title"
          accessibilityLabel="Search documents by title"
          icon={<MagnifyingGlass size={18} color={c.ink2} />}
          returnKeyType="search"
          autoCorrect={false}
        />
      </View>
      {list.problem ? <View style={styles.pad}><Problem text={list.problem} /></View> : null}
      {list.rows.length ? (
        <View style={styles.list}>
          {list.rows.map((d) => (
            <Card
              key={d.id}
              style={styles.item}
              onPress={() => router.push({ pathname: "/staff/document", params: { id: String(d.id) } })}
              accessibilityLabel={`${d.title}. ${documentKind(d.file_type)}${d.seen ? "" : ", not opened yet"}. Open`}
            >
              {d.seen ? <T v="caption" color="ink2">{documentKind(d.file_type)}</T> : <Tag text={`${documentKind(d.file_type)}, new to you`} tone="tint" />}
              <T v="title2">{d.title}</T>
              <T v="footnote" color="ink2">{documentLine(d)}</T>
            </Card>
          ))}
          {list.next ? <Button label="Show more" kind="secondary" small onPress={() => void list.more()} busy={list.loading} /> : null}
        </View>
      ) : list.loading || list.problem ? null : query ? (
        <Empty title="Nothing found" text={`No document's title has "${query}" in it.`} />
      ) : (
        <Empty
          title={tab === "mine" ? "No documents of yours" : "Nothing shared with you yet"}
          text={tab === "mine"
            ? "Documents you add on the website's dashboard show here."
            : "Documents shared with you, your branch or your meetings show here."}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16, gap: 12 },
  list: { paddingHorizontal: 16, gap: 12 },
  item: { padding: 18, gap: 6 },
});
