// Unified web typography (apple-design-skill › typography.md): one variable typeface
// (Inter) bundled locally as the cross-platform companion to Apple's system font stack
// (-apple-system / SF Pro), replacing the earlier three-font mix.
import localFont from "next/font/local";

export const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});
