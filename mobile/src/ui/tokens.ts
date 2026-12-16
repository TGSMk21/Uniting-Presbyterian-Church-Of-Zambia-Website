// The app's visual system (docs/tasks/T25-app-redesign.md, "The design").
// Paper, ink, the crest's navy and one red. Values are chosen, not defaults.
import { THEME_COLORS } from "../lib/theme.js";

export const palettes = {
  light: {
    paper: THEME_COLORS.light,
    surface: "#FFFFFF",
    sunken: "#EEEAE2", // fields, segmented track
    ink: "#14161F",
    ink2: "#5E5F6B",
    ink3: "#9A9AA4",
    hairline: "rgba(20,22,31,0.09)",
    navy: "#182868",
    deep: "#0F1A44",
    onDeep: "#F6F3ED",
    onDeep2: "rgba(246,243,237,0.68)",
    red: "#C62828",
    tint: "#182868", // links and quiet actions
    primary: "#182868",
    onPrimary: "#FFFFFF",
    chrome: "rgba(246,243,237,0.78)", // the blurred bars
    chromeSolid: "#F6F3ED",
    shadow: "#14183A",
    scrim: "rgba(8,9,15,0.36)",
    switchOn: "#182868",
    success: "#2E7D4F",
  },
  dark: {
    paper: THEME_COLORS.dark,
    surface: "#13151D",
    sunken: "#1A1D27",
    ink: "#F2EEE7",
    ink2: "#A3A1AA",
    ink3: "#6C6B75",
    hairline: "rgba(242,238,231,0.10)",
    navy: "#182868",
    deep: "#111A40",
    onDeep: "#F2EEE7",
    onDeep2: "rgba(242,238,231,0.66)",
    red: "#E5574C",
    tint: "#AEB9F2",
    primary: "#F2EEE7",
    onPrimary: "#08090F",
    chrome: "rgba(16,18,26,0.72)",
    chromeSolid: "#0E1017",
    shadow: "#000000",
    scrim: "rgba(0,0,0,0.5)",
    switchOn: "#5B6CCB",
    success: "#6CC28F",
  },
} as const;

export type Palette = { [K in keyof typeof palettes.light]: string };
export type Scheme = keyof typeof palettes;

// Each weight is its own family: Android picks a font by name, not by weight.
export const fonts = {
  display: "CormorantGaramond_600SemiBold",
  displayMedium: "CormorantGaramond_500Medium",
  displayItalic: "CormorantGaramond_500Medium_Italic",
  motto: "CormorantGaramond_700Bold",
  read: "Newsreader_400Regular",
  readItalic: "Newsreader_400Regular_Italic",
  readMedium: "Newsreader_500Medium",
  ui: "HankenGrotesk_400Regular",
  uiMedium: "HankenGrotesk_500Medium",
  uiSemi: "HankenGrotesk_600SemiBold",
};

// Cormorant's figures are old-style by default (a 1 looks like an I); headings use lining figures.
const LINING: ('lining-nums')[] = ["lining-nums"];

// Large text set tighter, small text slightly looser (letterSpacing is in points).
export const type = {
  hero: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 44, lineHeight: 46, letterSpacing: -0.8 },
  largeTitle: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 38, lineHeight: 42, letterSpacing: -0.6 },
  title: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.3 },
  title2: { fontVariant: LINING, fontFamily: fonts.display, fontSize: 23, lineHeight: 27, letterSpacing: -0.15 },
  verse: { fontFamily: fonts.displayItalic, fontSize: 25, lineHeight: 33, letterSpacing: -0.2 },
  quote: { fontFamily: fonts.readItalic, fontSize: 18, lineHeight: 27, letterSpacing: 0 },
  read: { fontFamily: fonts.read, fontSize: 19, lineHeight: 30, letterSpacing: 0 },
  readSmall: { fontFamily: fonts.read, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  headline: { fontFamily: fonts.uiSemi, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, letterSpacing: 0 },
  callout: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  subhead: { fontFamily: fonts.uiMedium, fontSize: 14, lineHeight: 19, letterSpacing: 0.05 },
  footnote: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  caption: { fontFamily: fonts.uiMedium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  label: { fontFamily: fonts.uiSemi, fontSize: 11, lineHeight: 14, letterSpacing: 1.6, textTransform: "uppercase" as const },
  button: { fontFamily: fonts.uiSemi, fontSize: 16, lineHeight: 20, letterSpacing: 0 },
  tab: { fontFamily: fonts.uiSemi, fontSize: 10.5, lineHeight: 13, letterSpacing: 0.3 },
};
export type TypeName = keyof typeof type;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40, gutter: 20 };
export const radius = { s: 10, m: 14, l: 20, xl: 28, pill: 999 };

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
