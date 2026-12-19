// If any part of the app breaks while drawing, show what happened and a way back, never a
// blank screen (T24). Settings, favourites and gifts live on the phone, so nothing is lost.
import { reloadAppAsync } from "expo";
import { Component, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { msg, t } from "../lib/i18n/index.js";

export const CRASH_TITLE = msg("Something in the app stopped working");
export const CRASH_TEXT =
  msg("Nothing saved on this phone has been lost. Restart the app to carry on. If it keeps happening, tell the church office which page you were on.");

export class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error: unknown, info: { componentStack?: string | null }) {
    // Kept in the phone's own log for anyone debugging with a cable; never shown.
    console.error("App crash", error, info?.componentStack);
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    // Plain views only: the theme or fonts may be what broke.
    return (
      <View style={styles.page} accessibilityRole="alert">
        <Text style={styles.title}>{t(CRASH_TITLE)}</Text>
        <Text style={styles.text}>{t(CRASH_TEXT)}</Text>
        <Text
          accessibilityRole="button"
          onPress={() => void reloadAppAsync("crash screen").catch(() => this.setState({ crashed: false }))}
          style={styles.button}
        >
          {t("Restart the app")}
        </Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F6F3ED", justifyContent: "center", padding: 32, gap: 14 },
  title: { fontSize: 26, lineHeight: 31, color: "#14161F", fontWeight: "600" },
  text: { fontSize: 16, lineHeight: 23, color: "#5E5F6B" },
  button: {
    marginTop: 12, alignSelf: "flex-start", backgroundColor: "#182868", color: "#FFFFFF", fontSize: 16,
    fontWeight: "600", paddingHorizontal: 26, paddingVertical: 15, borderRadius: 999, overflow: "hidden",
  },
});
