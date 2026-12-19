// Search engines and link previews (T41): the site's address, page titles and descriptions, and the
// structured data (schema.org JSON-LD) that tells Google what each page is about: the church, each
// branch as a place of worship, sermons as videos and events as events. Plain logic, tested in
// tests/seo.test.mjs.
import { plainDashes } from "./plainText.mjs";

export const CHURCH_NAME = "Uniting Presbyterian Church In Zambia";
export const SHORT_NAME = "UPCZ";
export const CHURCH_DESCRIPTION =
  "One church, many homes. A family of branches across Zambia, rooted in the Gospel. Find a branch near you, service times, sermons and events.";

// The public address. Set NEXT_PUBLIC_SITE_URL when the church moves to its own domain; every
// canonical link, the sitemap and the link previews follow it.
const DEFAULT_SITE = "https://uniting-presbyterian-church-of-zamb-navy.vercel.app";

export function siteUrl(env = process.env) {
  const raw = String(env?.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s/]+$/.test(raw) ? raw : DEFAULT_SITE;
}

export function absoluteUrl(path = "/", base = siteUrl()) {
  const clean = String(path ?? "/");
  if (/^https?:\/\//.test(clean)) return clean;
  return `${base}${clean.startsWith("/") ? "" : "/"}${clean}`;
}

// Words for a description: no markup stars, no em dashes, one line, and at most about 160
// characters, cut at a word.
export function describe(text, max = 160) {
  const flat = plainDashes(String(text ?? "").replace(/[*_]/g, "")).replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
}

// A short branch name for titles: "Kabwata Presbyterian Church" stays as it is.
export function branchTitle(branch) {
  return plainDashes(String(branch?.name ?? "").trim()) || "Branch";
}

// What a branch page tells search engines and link previews.
export function branchPageMeta(branch, { page = "home", title, description } = {}) {
  const name = branchTitle(branch);
  const slug = String(branch?.slug ?? "");
  const where = String(branch?.address ?? "").trim();
  const paths = { home: "", sermons: "/sermons", events: "/projects-and-events", about: "/about" };
  const fallback = {
    home: `${name}${where ? `, ${where}` : ""}. A branch of the ${CHURCH_NAME}: service times, sermons, events and how to find us.`,
    sermons: `Sermons from ${name}: watch services and messages on YouTube.`,
    events: `Projects and events at ${name}: what's coming up and what the branch is building.`,
    about: `About ${name}: our ministers, our story and our service times.`,
  };
  const heading = { home: name, sermons: `Sermons at ${name}`, events: `Projects and events at ${name}`, about: `About ${name}` };
  // No openGraph here: a page's openGraph replaces the layout's whole, losing the shared picture.
  // Link previews take this title and description instead.
  return {
    title: title ?? heading[page] ?? name,
    description: describe(description || fallback[page] || fallback.home),
    alternates: { canonical: `/${slug}${paths[page] ?? ""}` },
  };
}

// Link-preview settings every page shares. A page that sets its own openGraph starts from these.
export const SHARED_OPEN_GRAPH = { siteName: CHURCH_NAME, locale: "en_ZM", type: "website" };

// --- Structured data ---

// The church's own profiles elsewhere (schema.org "sameAs"), from the links socialLinks() keeps.
// A WhatsApp link is a chat or a channel to join, not a profile, so it stays out.
export function profileLinks(links = []) {
  return links.filter((l) => l?.kind === "facebook" || l?.kind === "youtube").map((l) => l.href);
}

// Into a <script type="application/ld+json">: a "<" in staff's words can't end the script early.
export function jsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function organizationLd({ base = siteUrl(), email, phone, sameAs = [] } = {}) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${base}/#church`,
    name: CHURCH_NAME,
    alternateName: SHORT_NAME,
    url: `${base}/`,
    logo: `${base}/crest.png`,
    description: CHURCH_DESCRIPTION,
    areaServed: { "@type": "Country", name: "Zambia" },
    ...(email ? { email } : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export function websiteLd({ base = siteUrl() } = {}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${base}/#website`,
    name: CHURCH_NAME,
    alternateName: SHORT_NAME,
    url: `${base}/`,
    publisher: { "@id": `${base}/#church` },
    inLanguage: "en",
  };
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function hhmm(value) {
  const text = String(value ?? "").slice(0, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : "";
}

// The days a service time is on, from words like "Every Sunday", "Wednesdays" or "Monday to
// Friday", as schema.org names them.
export function serviceDays(text) {
  const words = String(text ?? "").toLowerCase();
  // Whole day names or their short forms only, so "month" or "sunrise" aren't days.
  const day = /\b(mon(?:day)?|tues?(?:day)?|wed(?:nesday)?|thu(?:rs?)?(?:day)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)s?\b/g;
  const found = [...words.matchAll(day)].map((m) => DAY_NAMES.findIndex((d) => d.toLowerCase().startsWith(m[1].slice(0, 3))));
  if (found.length === 2 && /\b(to|through|until)\b|[-\u2013]/.test(words) && found[0] < found[1]) {
    return DAY_NAMES.slice(found[0], found[1] + 1);
  }
  return [...new Set(found)].map((i) => DAY_NAMES[i]);
}

// A branch as a church building people can find: name, address, map point, contacts, services.
export function branchLd(branch, { base = siteUrl(), sameAs = [] } = {}) {
  const slug = String(branch?.slug ?? "");
  const url = `${base}/${slug}`;
  const lat = Number(branch?.latitude);
  const lng = Number(branch?.longitude);
  const services = (Array.isArray(branch?.service_times) ? branch.service_times : [])
    .map((s) => ({ days: serviceDays(s?.day), opens: hhmm(s?.start_time), closes: hhmm(s?.end_time) }))
    .filter((s) => s.days.length && s.opens)
    .map((s) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: s.days.map((d) => `https://schema.org/${d}`),
      opens: s.opens,
      ...(s.closes && s.closes > s.opens ? { closes: s.closes } : {}),
    }));
  const address = String(branch?.address ?? "").trim();
  return {
    "@context": "https://schema.org",
    "@type": "Church",
    "@id": `${url}#church`,
    name: branchTitle(branch),
    url,
    ...(branch?.tagline ? { description: describe(branch.tagline) } : {}),
    ...(address ? { address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "ZM" } } : {}),
    ...(Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng } } : {}),
    ...(branch?.contact_email ? { email: branch.contact_email } : {}),
    ...(branch?.contact_phone ? { telephone: branch.contact_phone } : {}),
    ...(branch?.logo ? { logo: branch.logo } : {}),
    ...(branch?.hero_image ? { image: branch.hero_image } : {}),
    ...(services.length ? { openingHoursSpecification: services } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    parentOrganization: { "@id": `${base}/#church` },
  };
}

// A sermon as a video Google can show with its picture, length and date. A stream still live is
// left out: Google wants a broadcast's times for those, which the site doesn't keep.
export function sermonLd(sermon, branch, { base = siteUrl() } = {}) {
  const id = String(sermon?.video_id ?? "");
  if (!/^[\w-]{6,20}$/.test(id) || sermon?.is_live) return null;
  const slug = String(branch?.slug ?? sermon?.branch_slug ?? "");
  const words = describe(sermon?.description || [sermon?.series, sermon?.reference_verse].filter(Boolean).join(". ") || `A sermon at ${branchTitle(branch)}.`);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: plainDashes(sermon?.title || "Sermon"),
    description: words,
    thumbnailUrl: [`https://i.ytimg.com/vi/${id}/hqdefault.jpg`],
    ...(sermon?.preached_at ? { uploadDate: sermon.preached_at } : {}),
    ...(/^P(T(\d+H)?(\d+M)?(\d+S)?|\d+D.*)$/.test(String(sermon?.duration ?? "")) && sermon.duration !== "PT" ? { duration: sermon.duration } : {}),
    embedUrl: `https://www.youtube.com/embed/${id}`,
    url: `${base}/${slug}/sermons/${id}`,
    inLanguage: "en",
    publisher: { "@id": `${base}/#church` },
  };
}

// An event as Google reads it: name, start and end in Zambia's time (UTC+2), and where.
export function eventLd(activity, branch, { base = siteUrl() } = {}) {
  const day = String(activity?.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const start = hhmm(activity?.start_time);
  const end = hhmm(activity?.end_time);
  const at = (time) => (time ? `${day}T${time}:00+02:00` : day);
  const name = branchTitle(branch);
  const place = String(activity?.location ?? "").trim();
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: plainDashes(activity?.title || "Event"),
    startDate: at(start),
    ...(end && end > start ? { endDate: at(end) } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: place || name,
      address: { "@type": "PostalAddress", streetAddress: [place, String(branch?.address ?? "").trim()].filter(Boolean).join(", ") || name, addressCountry: "ZM" },
    },
    ...(activity?.details ? { description: describe(activity.details) } : {}),
    ...(activity?.photos?.[0]?.url ? { image: [activity.photos[0].url] } : {}),
    organizer: { "@type": "Organization", name, url: `${base}/${branch?.slug ?? ""}` },
    url: `${base}/${branch?.slug ?? ""}/projects-and-events`,
  };
}

// "Home > Kabwata > Sermons", for the trail under a result.
export function breadcrumbLd(trail, { base = siteUrl() } = {}) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, i) => ({ "@type": "ListItem", position: i + 1, name: step.name, item: absoluteUrl(step.path, base) })),
  };
}

// The trail for a branch page: Home > the branch > the page (> a sermon).
export function branchTrail(branch, steps = [], { base = siteUrl() } = {}) {
  const slug = String(branch?.slug ?? "");
  return breadcrumbLd([{ name: "Home", path: "/" }, { name: branchTitle(branch), path: `/${slug}` }, ...steps], { base });
}

// --- The sitemap ---

const NATIONAL = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/find-a-branch", priority: 0.9, changeFrequency: "weekly" },
  { path: "/contact", priority: 0.6, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
];
const BRANCH_PAGES = [
  { path: "", priority: 0.9, changeFrequency: "weekly" },
  { path: "/sermons", priority: 0.7, changeFrequency: "weekly" },
  { path: "/projects-and-events", priority: 0.7, changeFrequency: "weekly" },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" },
];

// Every public page: the national pages, each active branch's four pages and each sermon.
// `sermons` maps a branch slug to its sermons ({ video_id, preached_at }). Only sermons carry a
// date: a page stamped "changed now" on every visit teaches search engines to ignore the dates.
export function sitemapEntries({ branches = [], sermons = {}, base = siteUrl() } = {}) {
  const at = (iso) => {
    const time = Date.parse(String(iso ?? ""));
    return Number.isNaN(time) ? {} : { lastModified: new Date(time) };
  };
  const out = NATIONAL.map((p) => ({ url: absoluteUrl(p.path, base), changeFrequency: p.changeFrequency, priority: p.priority }));
  const seen = new Set();
  for (const branch of branches) {
    const slug = String(branch?.slug ?? "");
    if (!/^[a-z0-9-]+$/.test(slug) || branch?.is_active === false || seen.has(slug)) continue;
    seen.add(slug);
    for (const p of BRANCH_PAGES) {
      out.push({ url: `${base}/${slug}${p.path}`, changeFrequency: p.changeFrequency, priority: p.priority });
    }
    const videos = new Set();
    for (const sermon of sermons[slug] ?? []) {
      const id = String(sermon?.video_id ?? "");
      if (!/^[\w-]{6,20}$/.test(id) || videos.has(id) || sermon?.is_live) continue;
      videos.add(id);
      out.push({ url: `${base}/${slug}/sermons/${id}`, ...at(sermon.preached_at), changeFrequency: "yearly", priority: 0.5 });
    }
  }
  return out;
}

// What search engines may read: everything public, but not the staff dashboard or the private
// calendar files.
export function robotsRules({ base = siteUrl() } = {}) {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/calendar/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
