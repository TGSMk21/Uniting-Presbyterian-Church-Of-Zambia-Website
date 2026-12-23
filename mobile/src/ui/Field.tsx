import { forwardRef, useState, type ComponentRef, type ReactNode } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { T } from "./Text";
import { useTheme } from "./theme";
import { fonts } from "./tokens";

type Props = TextInputProps & { label?: string; hint?: string; error?: string | null; big?: boolean; prefix?: string; icon?: ReactNode; right?: ReactNode };

// A text field: a sunken well that lifts to Surface with a navy edge while you type.
export type FieldRef = ComponentRef<typeof TextInput>;

export const Field = forwardRef<FieldRef, Props>(function Field({ label, hint, error, big, prefix, icon, right, style, onFocus, onBlur, ...rest }, ref) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label ? <T v="subhead" color="ink2" style={styles.label}>{label}</T> : null}
      <View
        style={[
          styles.well,
          big && styles.big,
          { backgroundColor: focused ? c.surface : c.sunken, borderColor: error ? c.red : focused ? c.tint : "transparent" },
        ]}
      >
        {icon ? <View style={styles.icon}>{icon}</View> : null}
        {prefix ? <T style={[styles.prefix, big && { fontSize: 30, lineHeight: 36 }]} color="ink2">{prefix}</T> : null}
        <TextInput
          ref={ref}
          placeholderTextColor={c.ink3}
          selectionColor={c.tint}
          cursorColor={c.tint}
          maxFontSizeMultiplier={1.4}
          // Screen readers name the box by its label, which is drawn above it.
          accessibilityLabel={label}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, big && styles.bigInput, { color: c.ink }, style]}
        />
        {right ? <View style={styles.rightSlot}>{right}</View> : null}
      </View>
      {error ? <T v="footnote" style={[styles.after, { color: c.red }]} accessibilityLiveRegion="polite">{error}</T> : null}
      {!error && hint ? <T v="footnote" color="ink2" style={styles.after}>{hint}</T> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 0 },
  label: { marginBottom: 8, marginLeft: 4 },
  well: { flexDirection: "row", alignItems: "center", borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, minHeight: 54 },
  big: { minHeight: 72, borderRadius: 18 },
  prefix: { fontFamily: fonts.display, fontSize: 20, marginRight: 6 },
  // The well itself shows focus (a navy edge), so the browser outline is not needed in previews.
  input: { flex: 1, fontFamily: fonts.ui, fontSize: 17, paddingVertical: 14, outlineStyle: "none" } as object,
  bigInput: { fontVariant: ["lining-nums"], fontFamily: fonts.display, fontSize: 30, paddingVertical: 12 },
  icon: { marginRight: 10 },
  rightSlot: { marginLeft: 8 },
  after: { marginTop: 8, marginLeft: 4 },
});
