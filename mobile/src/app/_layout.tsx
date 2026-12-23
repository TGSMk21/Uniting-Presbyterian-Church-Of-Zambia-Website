// The app's root: the opening draws the crest at once, while fonts, saved settings and saved
// content are read underneath; it lifts away when both are done. A first run sees Welcome
// after the opening; after that, the tabs.
import { useFonts } from "expo-font";
import { router, Stack } from "expo-router";
import * as NavigationBar from "expo-navigation-bar";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { THEME_COLORS } from "../lib/theme.js";
import { hydratePrefs } from "../platform/prefs";
import { openPage } from "../platform/links";
import { onPushOpened } from "../platform/push";
import { onPostReminderOpened, onReminderOpened } from "../platform/reminders";
import { AppProvider, useApp } from "../state/app";
import { BibleProvider } from "../state/bible";
import { LanguageProvider } from "../state/language";
import { PushProvider } from "../state/push";
import { StaffProvider } from "../state/staff";
import { VideoPlayerProvider } from "../state/player";
import { CrashScreen } from "../ui/CrashScreen";
import { FONT_FILES } from "../ui/fonts";
import { Opening } from "../ui/Opening";
import { ThemeProvider, useTheme } from "../ui/theme";
import { VideoOverlay } from "../ui/VideoOverlay";

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 120, fade: true });
const hideSplash = () => void SplashScreen.hideAsync().catch(() => {});

export default function Root() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const [prefsReady, setPrefsReady] = useState(false);
  const [opening, setOpening] = useState(true);
  const [appReady, setAppReady] = useState(false);
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  useEffect(() => {
    void hydratePrefs().then(() => setPrefsReady(true));
    // In case the opening never draws, the splash still goes.
    const t = setTimeout(hideSplash, 4000);
    return () => clearTimeout(t);
  }, []);
  const fontsReady = fontsLoaded || !!fontError;
  // The opening starts at once, over the app while fonts and settings are read underneath.
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: THEME_COLORS[scheme] }}>
      {fontsReady && prefsReady ? (
        <CrashScreen>
          <LanguageProvider>
            <ThemeProvider>
              <AppProvider>
                <BibleProvider>
                  <StaffProvider>
                    <PushProvider>
                      <VideoPlayerProvider>
                        <Shell onReady={() => setAppReady(true)} />
                      </VideoPlayerProvider>
                    </PushProvider>
                  </StaffProvider>
                </BibleProvider>
              </AppProvider>
            </ThemeProvider>
          </LanguageProvider>
        </CrashScreen>
      ) : null}
      {opening ? <Opening fontsReady={fontsReady} appReady={appReady} onFirstFrame={hideSplash} onDone={() => setOpening(false)} /> : null}
    </GestureHandlerRootView>
  );
}

function Shell({ onReady }: { onReady: () => void }) {
  const { ready, firstRunDone } = useApp();
  const { c, scheme } = useTheme();

  useEffect(() => {
    if (!ready) return;
    // One frame after the first pages render, so the opening lifts onto a drawn page.
    const id = requestAnimationFrame(() => onReady());
    return () => cancelAnimationFrame(id);
  }, [ready, onReady]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.paper).catch(() => {});
    if (Platform.OS === "android") NavigationBar.setStyle(scheme === "dark" ? "light" : "dark");
  }, [c.paper, scheme]);

  useEffect(() => onReminderOpened((id) => router.push({ pathname: "/event/[id]", params: { id } })), []);
  useEffect(() => onPostReminderOpened(({ id, scope }) => router.push({ pathname: "/staff/post", params: { scope, id } })), []);
  // A message from the church's server opens its page (T35), once the pages are there.
  useEffect(() => {
    if (!ready || !firstRunDone) return;
    return onPushOpened((route) => {
      // Giving and the rest of the dashboard are on the website; the workspace opens here (T40).
      if ("external" in route && route.external) void openPage(route.external);
      else if (route.pathname === "/") router.navigate("/");
      else router.push(route as never);
    });
  }, [ready, firstRunDone]);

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
          <Stack.Screen name="language" />
          <Stack.Screen name="favourites" />
          <Stack.Screen name="giving-history" />
          <Stack.Screen name="gift/[token]" />
          <Stack.Screen name="notices" />
          <Stack.Screen name="events" />
          <Stack.Screen name="bible-read" />
          <Stack.Screen name="bible-books" />
          <Stack.Screen name="bible-search" />
          <Stack.Screen name="sermon/[id]" />
          <Stack.Screen name="message/[id]" />
          <Stack.Screen name="hymnbook/[collection]" />
          <Stack.Screen name="hymn/[collection]/[id]" />
          <Stack.Screen name="staff/notices" />
          <Stack.Screen name="staff/notice" />
          <Stack.Screen name="staff/events" />
          <Stack.Screen name="staff/event" />
          <Stack.Screen name="staff/sermons" />
          <Stack.Screen name="staff/sermon" />
          <Stack.Screen name="staff/messages" />
          <Stack.Screen name="staff/message" />
          <Stack.Screen name="staff/posts" />
          <Stack.Screen name="staff/post" />
          <Stack.Screen name="staff/post-edit" />
          <Stack.Screen name="staff/workspace" />
          <Stack.Screen name="staff/meetings" />
          <Stack.Screen name="staff/meeting" />
          <Stack.Screen name="staff/work" />
          <Stack.Screen name="staff/work-item" />
          <Stack.Screen name="staff/documents" />
          <Stack.Screen name="staff/document" />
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
      {firstRunDone ? <VideoOverlay /> : null}
    </>
  );
}
