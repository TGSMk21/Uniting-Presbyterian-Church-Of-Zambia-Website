// The app's root: fonts and saved settings are read while the splash shows, then the
// theme, the person's details and the pages. A first run sees Welcome; after it, the tabs.
import { useFonts } from "expo-font";
import { router, Stack } from "expo-router";
import * as NavigationBar from "expo-navigation-bar";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { hydratePrefs } from "../platform/prefs";
import { onReminderOpened } from "../platform/reminders";
import { AppProvider, useApp } from "../state/app";
import { CrashScreen } from "../ui/CrashScreen";
import { FONT_FILES } from "../ui/fonts";
import { ThemeProvider, useTheme } from "../ui/theme";

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 280, fade: true });

export default function Root() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const [prefsReady, setPrefsReady] = useState(false);
  useEffect(() => {
    void hydratePrefs().then(() => setPrefsReady(true));
  }, []);
  if ((!fontsLoaded && !fontError) || !prefsReady) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <CrashScreen>
        <ThemeProvider>
          <AppProvider>
            <Shell />
          </AppProvider>
        </ThemeProvider>
      </CrashScreen>
    </GestureHandlerRootView>
  );
}

function Shell() {
  const { ready, firstRunDone } = useApp();
  const { c, scheme } = useTheme();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.paper).catch(() => {});
    if (Platform.OS === "android") NavigationBar.setStyle(scheme === "dark" ? "light" : "dark");
  }, [c.paper, scheme]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(() => onReminderOpened((id) => router.push({ pathname: "/event/[id]", params: { id } })), []);

  if (!ready) return null;
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.paper },
          animation: Platform.OS === "android" ? "ios_from_right" : "default",
        }}
      >
        <Stack.Protected guard={firstRunDone}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="you" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="favourites" />
          <Stack.Screen name="give" />
          <Stack.Screen name="notices" />
          <Stack.Screen name="sermon/[id]" />
          <Stack.Screen name="message/[id]" />
          <Stack.Screen name="hymnbook/[collection]" />
          <Stack.Screen name="hymn/[collection]/[id]" />
          <Stack.Screen
            name="event/[id]"
            options={{
              presentation: "formSheet",
              sheetAllowedDetents: [0.62, 1],
              sheetGrabberVisible: true,
              sheetCornerRadius: 28,
              contentStyle: { backgroundColor: c.surface },
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!firstRunDone}>
          <Stack.Screen name="welcome" options={{ animation: "fade" }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
