// Staff: one document in the workspace (T40). Written text, Word files and text files are shown
// here; PDFs, pictures, Excel and PowerPoint files open on the website's dashboard, where they can
// be downloaded. Opening it here tells the owner it was seen, as the dashboard does.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SITE_URL } from "../../lib/staff.js";
import { documentKind, documentLine, documentsPath, previewOf, readsInApp, workspaceProblem } from "../../lib/workspace.js";
import { openPage } from "../../platform/links";
import { useStaff } from "../../state/staff";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Browser } from "../../ui/icons";
import { Screen } from "../../ui/Screen";
import { NotSignedIn, Problem } from "../../ui/StaffParts";
import { T } from "../../ui/Text";
import { useTheme } from "../../ui/theme";
import { DocumentBlocks, NotInWorkspace, useWorkspaceItem } from "../../ui/WorkspaceParts";
import type { DocumentRow } from "./documents";

type Document = DocumentRow & { description: string };
type Preview = ReturnType<typeof previewOf>;

export default function StaffDocument() {
  const params = useLocalSearchParams<{ id?: string }>();
  const staff = useStaff();
  const { c } = useTheme();
  const id = params.id && /^\d{1,10}$/.test(params.id) ? params.id : null;
  const member = staff.status === "signed-in" && staff.me?.workspace !== false;
  const { item: doc, problem, load } = useWorkspaceItem<Document>(member && id ? documentsPath(id) : null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewProblem, setPreviewProblem] = useState<string | null>(null);
  const { request } = staff;
  const fileType = doc?.file_type ?? "";
  const version = doc?.version ?? 0;

  useEffect(() => {
    if (!id || !readsInApp(fileType)) return;
    let live = true;
    void (async () => {
      const { status, data } = await request(documentsPath(id, "preview"));
      if (!live) return;
      if (status === 200) {
        setPreview(previewOf(data));
        setPreviewProblem(null);
      } else {
        setPreviewProblem(workspaceProblem(status, data));
      }
    })();
    return () => {
      live = false;
    };
  }, [id, fileType, version, request]);

  if (staff.status !== "signed-in") return <Screen title="Document" back><NotSignedIn /></Screen>;
  if (!member) return <Screen title="Document" back><NotInWorkspace /></Screen>;
  if (!id) return <Screen title="Document" back><View style={styles.pad}><Problem text="This document couldn't be found." /></View></Screen>;
  if (!doc) {
    return (
      <Screen title="Document" eyebrow="Workspace" back onRefresh={load}>
        <View style={styles.pad}>{problem ? <Problem text={problem} /> : <T v="footnote" color="ink2">Loading the document.</T>}</View>
      </Screen>
    );
  }

  const dashboard = `${SITE_URL}/dashboard/documents/${doc.id}`;
  return (
    <Screen title={doc.title} eyebrow={documentKind(doc.file_type)} back onRefresh={load}>
      <View style={styles.pad}>
        <T v="footnote" color="ink2">
          {[documentLine(doc), doc.version > 1 ? `Version ${doc.version}` : ""].filter(Boolean).join(". ")}
          {doc.shared_with.length ? `. Shared with ${doc.shared_with.join(", ")}.` : "."}
        </T>
        {doc.description ? <Card style={styles.card}><T v="callout" selectable>{doc.description}</T></Card> : null}
      </View>

      <View style={styles.pad}>
        {!readsInApp(doc.file_type) ? (
          <Card style={styles.card}>
            <T v="callout">This {documentKind(doc.file_type) === "Picture" ? "picture" : `${documentKind(doc.file_type)} file`} opens on the website's dashboard, where you can read or download it.</T>
          </Card>
        ) : preview && "text" in preview ? (
          <Card style={styles.card}><T v="read" selectable>{preview.text || "This document is empty."}</T></Card>
        ) : preview && "blocks" in preview && preview.blocks?.length ? (
          <DocumentBlocks blocks={preview.blocks} />
        ) : preview ? (
          <Card style={styles.card}><T v="callout">This file couldn't be shown here. Open it on the dashboard instead.</T></Card>
        ) : previewProblem ? (
          <Problem text={previewProblem} />
        ) : (
          <T v="footnote" color="ink2">Loading the document.</T>
        )}
        <Button
          label="Open on the dashboard"
          kind={readsInApp(doc.file_type) ? "quiet" : "secondary"}
          small={readsInApp(doc.file_type)}
          icon={readsInApp(doc.file_type) ? undefined : <Browser size={20} color={c.ink} weight="duotone" />}
          onPress={() => void openPage(dashboard)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, marginBottom: 16, gap: 10 },
  card: { padding: 18, gap: 8 },
});
