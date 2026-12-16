// Inset grouped lists (You, Settings): rows on one card, divided by inset hairlines.
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { haptic } from "../platform/haptics";
import { useCardStyle } from "./Card";
import { CaretRight } from "./icons";
import { Press } from "./Press";
import { T } from "./Text";
import { useTheme } from "./theme";

export function Group({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const card = useCardStyle();
  const { c } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.group}>
      {title ? <T v="label" color="ink2" style={styles.title}>{title}</T> : null}
      <View style={[card, styles.card]}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 && <View style={[styles.rule, { backgroundColor: c.hairline }]} />}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? <T v="footnote" color="ink2" style={styles.footer}>{footer}</T> : null}
    </View>
  );
}

type RowProps = {
  icon?: ReactNode;
  title: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  chevron?: boolean;
  right?: ReactNode;
};

export function Row({ icon, title, detail, value, onPress, danger, chevron = !!onPress, right }: RowProps) {
  const { c } = useTheme();
  const body = (
    <View style={styles.row}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <View style={styles.text}>
        <T v="body" style={danger ? { color: c.red } : undefined}>{title}</T>
        {detail ? <T v="footnote" color="ink2">{detail}</T> : null}
      </View>
      {value ? <T v="callout" color="ink2" numberOfLines={1} style={styles.value}>{value}</T> : null}
      {right}
      {chevron ? <CaretRight size={16} color={c.ink3} weight="bold" /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Press onPress={onPress} scaleTo={0.985} feedback="tap" accessibilityLabel={title}>
      {body}
    </Press>
  );
}

export function ToggleRow({ icon, title, detail, value, onChange, disabled }: {
  icon?: ReactNode; title: string; detail?: string; value: boolean; onChange: (on: boolean) => void; disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Row
      icon={icon}
      title={title}
      detail={detail}
      right={
        <Switch
          value={value}
          disabled={disabled}
          accessibilityLabel={title}
          onValueChange={(on) => {
            haptic.toggle(on);
            onChange(on);
          }}
          trackColor={{ true: c.switchOn, false: c.sunken }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={c.sunken}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  group: { marginBottom: 28 },
  title: { marginLeft: 20, marginBottom: 8 },
  card: { overflow: "hidden" },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 52 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 22, alignItems: "center" },
  text: { flex: 1, gap: 2 },
  value: { maxWidth: "45%" },
  footer: { marginHorizontal: 20, marginTop: 8 },
});
