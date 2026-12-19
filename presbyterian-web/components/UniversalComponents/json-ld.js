import { jsonLd } from "@/Utilities/seo.mjs";

// Structured data for search engines (T41): what this page is about, in schema.org terms. Browsers
// never run it; the type tells them it is data.
export default function JsonLd({ data }) {
  const items = (Array.isArray(data) ? data : [data]).filter(Boolean);
  if (!items.length) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(items.length === 1 ? items[0] : items) }} />;
}
