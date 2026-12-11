import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { newsreader, libreFranklin } from "./fonts";
import { themeScript } from "@/Utilities/theme.mjs";

export const metadata = {
  title: "Uniting Presbyterian Church in Zambia",
  description: "One church, many branches across Zambia, rooted in the Gospel.",
};

export default function RootLayout({ children }) {
  return (
    // The theme script sets data-theme on <html> before React loads, hence suppressHydrationWarning.
    <html lang="en-GB" className={`${newsreader.variable} ${libreFranklin.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
