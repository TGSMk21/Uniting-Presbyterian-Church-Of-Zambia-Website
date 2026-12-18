// Pieces shared by the staff pages: a field that opens a picker, the branch switch, a
// remove row that asks twice, the problem line, and the page for someone not signed in.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { haptic } from "../platform/haptics";
import type { StaffBranch } from "../state/staffContent";
import { Empty } from "./Bits";
import { BranchList, shortName } from "./BranchList";
import { Group, Row } from "./Group";
import { Trash, WarningCircle } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";

export function PickField({ label, value, placeholder, onPress, error, icon, onClear }: {
  label: string; value: string; placeholder: string; onPress: () => void; error?: string | null; icon?: ReactNode; onClear?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.flex}>
      <T v="subhead" color="ink2" style={styles.label}>{label}</T>
      <Press
        onPress={onPress}
        feedback="tap"
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        style={[styles.well, { backgroundColor: c.sunken, borderColor: error ? c.red : "transparent" }]}
      >
        {icon ? <View style={styles.icon}>{icon}</View> : null}
        <T v="body" color={value ? "ink" : "ink3"} numberOfLines={1} style={styles.flex}>{value || placeholder}</T>
        {onClear && value ? (
          <Press onPress={onClear} hitSlop={10} accessibilityLabel={`Clear ${label.toLowerCase()}`}>
            <T v="subhead" color="tint">Clear</T>
          </Press>
        ) : null}
      </Press>
      {error ? <T v="footnote" style={[styles.after, { color: c.red }]} accessibilityLiveRegion="polite">{error}</T> : null}
    </View>
  );
}

// Which branch is being managed, for staff with more than one (national admins).
export function BranchSwitch({ branches, branch, onChange }: { branches: StaffBranch[]; branch: StaffBranch; onChange: (slug: string) => void }) {
  const [open, setOpen] = useState(false);
  if (branches.length < 2) return null;
  return (
    <View style={styles.switch}>
      <Group>
        <Row title="Branch" value={shortName(branch.name)} onPress={() => setOpen((now) => !now)} />
      </Group>
      {open ? (
        <View style={styles.list}>
          <BranchList
            branches={branches}
            value={branch.slug}
            onChange={(slug) => {
              setOpen(false);
              onChange(slug);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

// Removing asks once more, in place: "Tap again to remove".
export function RemoveRow({ what, onRemove, busy, footer = "Members will stop seeing it." }: {
  what: string; onRemove: () => void; busy?: boolean; footer?: string;
}) {
  const { c } = useTheme();
  const [asking, setAsking] = useState(false);
  return (
    <Group footer={asking ? footer : undefined}>
      <Row
        icon={<Trash size={22} color={c.red} weight="duotone" />}
        title={busy ? "Removing" : asking ? `Tap again to remove this ${what}` : `Remove this ${what}`}
        danger
        chevron={false}
        onPress={busy ? undefined : () => {
          if (!asking) {
            haptic.warn();
            setAsking(true);
            return;
          }
          setAsking(false);
          onRemove();
        }}
      />
    </Group>
  );
}

export function Problem({ text }: { text: string | null | undefined }) {
  const { c } = useTheme();
  if (!text) return null;
  return (
    <View style={[styles.problem, { backgroundColor: c.sunken }]} accessibilityLiveRegion="polite">
      <WarningCircle size={18} color={c.red} weight="fill" />
      <T v="footnote" color="ink" style={styles.flex}>{text}</T>
    </View>
  );
}

export function NotSignedIn() {
  return (
    <Empty
      title="Sign in as staff first"
      text="Staff pages are for ministers and branch staff. Sign in on the You page."
      action="Go to You"
      onAction={() => router.replace("/you")}
    />
  );
}

export function NoBranch() {
  return (
    <Empty
      title="Nothing to manage here"
      text="Your role doesn't look after a branch's content. The website's dashboard has your work."
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  label: { marginBottom: 8, marginLeft: 4 },
  well: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, minHeight: 54 },
  icon: { width: 20, alignItems: "center" },
  after: { marginTop: 8, marginLeft: 4 },
  switch: { paddingHorizontal: 16 },
  list: { marginTop: -12, marginBottom: 24 },
  problem: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
});
