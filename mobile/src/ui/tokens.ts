// The app's visual system (docs/tasks/T25-app-redesign.md, "The design").
// Paper, ink, the crest's navy and one red. Values are chosen, not defaults.
import { THEME_COLORS } from "../lib/theme.js";

export const palettes = {
  light: {
    paper: THEME_COLORS.light,
    surface: "#FFFFFF",
    sunken: "#EDE9E1", // fields, segmented track
    ink: "#1C1B18",
    ink2: "#6A665F",
    ink3: "#9C978E",
    hairline: "rgba(28,27,24,0.10)",
    navy: "#182868",
    deep: "#182868",
    onDeep: "#F6F3ED",
    onDeep2: "rgba(246,243,237,0.70)",
    red: "#C62828",
    tint: "#182868", // links and quiet actions
    primary: "#1C1B18",
    onPrimary: "#F6F3ED",
    chrome: "#F6F3ED",
    chromeSolid: "#F6F3ED",
    shadow: "#1C1B18",
    scrim: "rgba(20,19,17,0.36)",
    switchOn: "#182868",
    success: "#2E7D4F",
  },
  // Warm charcoal rather than blue-black: easier on the eyes at night.
  dark: {
    paper: THEME_COLORS.dark,
    surface: "#252420",
    sunken: "#2C2B27",
    ink: "#EEEBE4",
    ink2: "#AAA69E",
    ink3: "#77736B",
    hairline: "rgba(238,235,228,0.09)",
    navy: "#182868",
    deep: "#1D2A66",
    onDeep: "#EEEBE4",
    onDeep2: "rgba(238,235,228,0.70)",
    red: "#E0675C",
    tint: "#B4BEEF",
    primary: "#EEEBE4",
    onPrimary: "#1B1A17",
    chrome: "#1B1A17",
    chromeSolid: "#1B1A17",
    shadow: "#000000",
    scrim: "rgba(0,0,0,0.5)",
    switchOn: "#6574C9",
    success: "#6CC28F",
  },
} as const;

export type Palette = { [K in keyof typeof palettes.light]: string };
export type Scheme = keyof typeof palettes;

// Each weight is its own family: Android picks a font by name, not by weight.
// Headings in Newsreader, a calm reading serif; Cormorant only for the motto, as on the website.
export const fonts = {
  display: "Newsreader_500Medium",
  displayMedium: "Newsreader_500Medium",
  displayItalic: "Newsreader_400Regular_Italic",
  motto: "CormorantGaramond_700Bold",
  read: "Newsreader_400Regular",
  readItalic: "Newsreader_400Regular_Italic",
  readMedium: "Newsreader_500Medium",
  ui: "HankenGrotesk_400Regular",
  uiMedium: "HankenGrotesk_500Medium",
  uiSemi: "HankenGrotesk_600SemiBold",
};

// Headings use lining figures, so numbers sit level with capitals.
const LINING: ('lining-nums')[] = ["lining-nums"];

// Large text set tighter, small text slightly looser (letterSpacing is in points).
export const type = {
  hero: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 31, lineHeight: 38, letterSpacing: -0.6 },
  largeTitle: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  title: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 23, lineHeight: 29, letterSpacing: -0.3 },
  title2: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 19, lineHeight: 25, letterSpacing: -0.15 },
  verse: { fontFamily: fonts.displayItalic, fontSize: 21, lineHeight: 30, letterSpacing: -0.1 },
  quote: { fontFamily: fonts.readItalic, fontSize: 18, lineHeight: 27, letterSpacing: 0 },
  read: { fontFamily: fonts.read, fontSize: 19, lineHeight: 30, letterSpacing: 0 },
  readSmall: { fontFamily: fonts.read, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  headline: { fontFamily: fonts.uiSemi, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, letterSpacing: 0 },
  callout: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  subhead: { fontFamily: fonts.uiMedium, fontSize: 14, lineHeight: 19, letterSpacing: 0.05 },
  footnote: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  caption: { fontFamily: fonts.uiMedium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  label: { fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 17, letterSpacing: 0 },
  button: { fontFamily: fonts.uiSemi, fontSize: 16, lineHeight: 20, letterSpacing: 0 },
  tab: { fontFamily: fonts.uiMedium, fontSize: 11, lineHeight: 14, letterSpacing: 0.1 },
};
export type TypeName = keyof typeof type;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40, gutter: 20 };
export const radius = { s: 10, m: 14, l: 18, xl: 24, pill: 999 };

// Springs as Apple describes them (response in seconds, damping ratio), for mass 1.
export function spring(response: number, dampingRatio = 1) {
  return {
    stiffness: Math.pow((2 * Math.PI) / response, 2),
    damping: (4 * Math.PI * dampingRatio) / response,
    mass: 1,
  };
}
export const springs = {
  default: spring(0.35), // critically damped: no overshoot
  press: spring(0.18),
  snap: spring(0.3, 0.86), // after a gesture with momentum
};
