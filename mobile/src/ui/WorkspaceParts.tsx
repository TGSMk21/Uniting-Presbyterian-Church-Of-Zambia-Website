// Pieces of the workspace pages (T40): a tag with a coloured dot, one item loaded each time its
// page comes into view, the page for staff outside the workspace, and a document's preview.
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { loadingProblem } from "../lib/workspace.js";
import { useStaff } from "../state/staff";
import { Empty } from "./Bits";
import { Card } from "./Card";
import { fonts, type Palette } from "./tokens";
import { T } from "./Text";
import { useTheme } from "./theme";


export function Tag({ text, tone }: { text: string; tone: string }) {
  const { c } = useTheme();
  const color = (tone in c ? tone : "ink2") as keyof Palette;
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: c[color] }]} />
      <T v="caption" color={color}>{text}</T>
    </View>
  );
}

// One meeting, piece of work or document. `replace` swaps in the answer to a step.
export function useWorkspaceItem<Item>(path: string | null) {
  const { request, status: staffStatus } = useStaff();
  const [item, setItem] = useState<Item | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);
  const signedIn = staffStatus === "signed-in";

  const load = useCallback(async () => {
    if (!path || !signedIn) return;
    const ticket = ++latest.current;
    setLoading(true);
    const { status, data } = await request(path);
    if (ticket !== latest.current) return;
    setLoading(false);
    if (status === 200) {
      setItem(data as Item);
      setProblem(null);
    } else {
      setProblem(loadingProblem(status, data));
    }
  }, [path, request, signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { item, problem, loading, load, replace: setItem, setProblem };
}

export function NotInWorkspace() {
  return (
    <Empty
      title="The workspace isn't part of your role"
      text="Meetings, work to prepare and shared documents are for ministers, elders and office holders."
    />
  );
}

type Run = { text: string; b: boolean; i: boolean; u: boolean };
type Block = { type: string; level?: number; runs?: Run[]; rows?: string[][] };

// Inside a heading the runs keep the heading's type; elsewhere they are body text.
function Runs({ runs, v = "body" }: { runs: Run[]; v?: "body" | "headline" | "title2" }) {
  return (
    <>
      {runs.map((run, i) => (
        <T
          key={i}
          v={v}
          style={[run.b && v === "body" && styles.bold, run.i && styles.italic, run.u && styles.under]}
        >
          {run.text}
        </T>
      ))}
    </>
  );
}

// A Word file's headings, paragraphs, list items and tables, as the server read them.
export function DocumentBlocks({ blocks }: { blocks: Block[] }) {
  const { c } = useTheme();
  return (
    <Card style={styles.page}>
      {blocks.map((block, i) => {
        if (block.type === "heading") {
          const v = block.level && block.level > 1 ? "headline" : "title2";
          return <T key={i} v={v} accessibilityRole="header" selectable><Runs runs={block.runs ?? []} v={v} /></T>;
        }
        if (block.type === "item") {
          return (
            <View key={i} style={styles.item}>
              <T v="body" color="ink2">{"\u2022"}</T>
              <T v="body" style={styles.flex} selectable><Runs runs={block.runs ?? []} /></T>
            </View>
          );
        }
        if (block.type === "table") {
          return (
            <View key={i} style={[styles.table, { borderColor: c.hairline }]}>
              {(block.rows ?? []).map((row, r) => (
                <View key={r} style={[styles.tr, r > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }]}>
                  {row.map((cell, k) => <T key={k} v="footnote" style={styles.td} selectable>{cell}</T>)}
                </View>
              ))}
            </View>
          );
        }
        if (block.type === "more") {
          return <T key={i} v="footnote" color="ink2">The rest of this document is on the dashboard.</T>;
        }
        return <T key={i} v="body" selectable><Runs runs={block.runs ?? []} /></T>;
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tag: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  page: { padding: 18, gap: 12 },
  item: { flexDirection: "row", gap: 8 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, overflow: "hidden" },
  tr: { flexDirection: "row" },
  td: { flex: 1, padding: 8 },
  bold: { fontFamily: fonts.uiSemi },
  italic: { fontStyle: "italic" },
  under: { textDecorationLine: "underline" },
});
