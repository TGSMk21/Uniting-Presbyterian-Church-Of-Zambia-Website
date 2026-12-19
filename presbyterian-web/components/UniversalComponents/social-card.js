// The picture a link shows when someone shares the website on WhatsApp, Facebook or in a message
// (T41). It is drawn like the site's page banners: the navy to red sweep, the crest and the
// heading face. Used by app/opengraph-image.js and app/[branch]/opengraph-image.js.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { CHURCH_NAME } from "@/Utilities/seo.mjs";

export const SOCIAL_CARD_SIZE = { width: 1200, height: 630 };

// Read once per server: the files never change while it runs.
const assets = Promise.all([
  readFile(join(process.cwd(), "assets/og/cormorant-garamond-latin-600-normal.woff")),
  readFile(join(process.cwd(), "assets/og/cormorant-garamond-latin-700-normal.woff")),
  readFile(join(process.cwd(), "assets/og/crest.png")),
]);

// Long branch names get a smaller heading so they stay on two lines.
function headingSize(text) {
  const n = String(text).length;
  if (n <= 24) return 96;
  if (n <= 40) return 80;
  return 64;
}

export async function socialCard({ eyebrow = CHURCH_NAME, title, line }) {
  const [semi, bold, crest] = await assets;
  const crestSrc = `data:image/png;base64,${crest.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          padding: "0 88px",
          gap: 72,
          background: "linear-gradient(135deg, #0f1a44 0%, #182868 55%, #c62828 100%)",
          color: "#ffffff",
          fontFamily: "Cormorant Garamond",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 300,
            height: 380,
            borderRadius: 28,
            background: "#faf6ee",
            flexShrink: 0,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not shown on a page */}
          <img src={crestSrc} width={210} height={290} alt="" />
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 20 }}>
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "rgba(255, 255, 255, 0.78)",
            }}
          >
            {eyebrow}
          </div>
          <div style={{ fontSize: headingSize(title), fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.01em" }}>{title}</div>
          {line ? (
            <div style={{ fontSize: 36, fontWeight: 600, lineHeight: 1.2, color: "rgba(255, 255, 255, 0.86)" }}>{line}</div>
          ) : null}
        </div>
      </div>
    ),
    {
      ...SOCIAL_CARD_SIZE,
      fonts: [
        { name: "Cormorant Garamond", data: semi, weight: 600, style: "normal" },
        { name: "Cormorant Garamond", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
