import { Text, type TextProps } from "react-native";
import { useTheme } from "./theme";
import { type, type Palette, type TypeName } from "./tokens";

type Props = TextProps & { v?: TypeName; color?: keyof Palette; center?: boolean };

// Every piece of text in the app. Grows with the phone's text size, up to 1.6 times.
export function T({ v = "body", color = "ink", center, style, ...rest }: Props) {
  const { c } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[type[v], { color: c[color] }, center && { textAlign: "center" }, style]}
    />
  );
}
