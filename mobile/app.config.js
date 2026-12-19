// The app's settings for Expo. Values that differ per build come from the environment:
//   EXPO_PUBLIC_API_URL      the church's API (GitHub variable UPCZ_API_URL)
//   EXPO_PUBLIC_PRIVACY_URL  the privacy page (GitHub variable UPCZ_PRIVACY_URL)
//   EXPO_PUBLIC_SITE_URL     the church's website, for staff sign-in (GitHub variable UPCZ_SITE_URL)
//   UPCZ_VERSION_CODE / UPCZ_VERSION_NAME   set by the release workflow
//   UPCZ_STREAM_PROOF        "1" only in the stream-proof build (.github/workflows/stream-proof.yml)
// google-services.json (Firebase, for messages from the church's server, T35) is written by the
// Android workflows from the UPCZ_GOOGLE_SERVICES secret. Without it the app builds without push.
const PAPER = "#F6F3ED"; // THEME_COLORS.light in src/lib/theme.js
const NIGHT = "#1B1A17"; // THEME_COLORS.dark
const NAVY = "#182868";
// The stream-proof build opens straight on the camera (src/app/live-proof.tsx).
const STREAM_PROOF = process.env.UPCZ_STREAM_PROOF === "1";
const GOOGLE_SERVICES = require("node:fs").existsSync(`${__dirname}/google-services.json`) ? "./google-services.json" : undefined;

module.exports = {
  expo: {
    name: "UPCZ",
    slug: "upcz",
    scheme: "upcz",
    version: process.env.UPCZ_VERSION_NAME || "2.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    backgroundColor: PAPER,
    android: {
      package: "org.upcz.app",
      versionCode: Number(process.env.UPCZ_VERSION_CODE || 1),
      ...(GOOGLE_SERVICES ? { googleServicesFile: GOOGLE_SERVICES } : {}),
      adaptiveIcon: {
        backgroundColor: PAPER,
        foregroundImage: "./assets/adaptive-foreground.png",
        monochromeImage: "./assets/adaptive-monochrome.png",
      },
      // Only what the app uses: the internet, reminders, the phone's calendar, the camera for
      // staff photos of their branch's events, the camera and microphone when staff go live
      // (both asked only then, never of members), and the location while the app is open, only
      // when someone taps "Find the nearest branch to me" (T42). Never in the background.
      blockedPermissions: [
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.ACCESS_BACKGROUND_LOCATION",
      ],
    },
    web: {
      bundler: "metro",
      output: "single",
      favicon: "./assets/favicon.png",
    },
    plugins: [
      "expo-router",
      "expo-font",
      "expo-web-browser",
      "expo-sharing",
      [
        "expo-image-picker",
        {
          cameraPermission: "UPCZ uses the camera when staff take a photo for their branch's events.",
          // Going live (T31) sends the microphone; false here would block it for the whole app.
          microphonePermission: "UPCZ uses the microphone when staff go live.",
        },
      ],
      [
        "expo-splash-screen",
        {
          // Blank paper: the opening (src/ui/Opening.tsx) draws the crest in as soon as the app
          // has started, so the splash shows only the colour it begins on.
          image: "./assets/splash-blank.png",
          imageWidth: 120,
          resizeMode: "contain",
          backgroundColor: PAPER,
          dark: { image: "./assets/splash-blank.png", backgroundColor: NIGHT },
        },
      ],
      ["expo-notifications", { icon: "./assets/notification-icon.png", color: NAVY }],
      [
        "expo-location",
        {
          // Asked only when someone taps "Find the nearest branch to me". The place stays on the
          // phone: the app works out the distances itself and sends nothing (T42).
          locationWhenInUsePermission: "UPCZ uses your location on this phone to find the branch nearest to you.",
          isAndroidBackgroundLocationEnabled: false,
          isAndroidForegroundServiceEnabled: false,
          isIosBackgroundLocationEnabled: false,
        },
      ],
      [
        "expo-calendar",
        { calendarPermission: "UPCZ adds the church events you choose to your calendar.", remindersPermission: false },
      ],
      "./plugins/withReleaseSigning.js",
      "./plugins/withNoGwpAsan.js",
    ],
    experiments: { typedRoutes: false },
  },
};
