import { CHURCH_DESCRIPTION, CHURCH_NAME, SHORT_NAME } from "@/Utilities/seo.mjs";

// /manifest.webmanifest (T41): the name and icon a phone uses when someone adds the site to their
// home screen.
export default function manifest() {
  return {
    name: CHURCH_NAME,
    short_name: SHORT_NAME,
    description: CHURCH_DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "browser",
    background_color: "#faf6ee",
    theme_color: "#182868",
    lang: "en",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
