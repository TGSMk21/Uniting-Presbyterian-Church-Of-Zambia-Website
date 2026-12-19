import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { inter, playfair, cormorant } from "./fonts";
import { themeScript } from "@/Utilities/theme.mjs";
import { CHURCH_DESCRIPTION, CHURCH_NAME, SHARED_OPEN_GRAPH, SHORT_NAME, siteUrl } from "@/Utilities/seo.mjs";

// Defaults for every page (T41). Each page adds its own title, description and canonical address;
// the template puts the church's name after the page's own title.
const verification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

export const metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: CHURCH_NAME, template: `%s | ${CHURCH_NAME}` },
  description: CHURCH_DESCRIPTION,
  applicationName: CHURCH_NAME,
  // No title or description here: each page's own fill the preview (Next copies them in).
  openGraph: SHARED_OPEN_GRAPH,
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: SHORT_NAME },
  ...(verification ? { verification: { google: verification } } : {}),
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf6ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0d121d" },
  ],
};

export default function RootLayout({ children }) {
  return (
    // The theme script sets data-theme on <html> before React loads, hence suppressHydrationWarning.
    <html lang="en" className={`${inter.variable} ${playfair.variable} ${cormorant.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${inter.className} antialiased`}>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
