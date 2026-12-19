// Search engines and link previews (T41): titles, descriptions, canonical addresses, the sitemap,
// robots.txt and the schema.org structured data. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  CHURCH_NAME,
  absoluteUrl,
  branchLd,
  branchPageMeta,
  branchTrail,
  breadcrumbLd,
  describe,
  eventLd,
  jsonLd,
  organizationLd,
  profileLinks,
  robotsRules,
  serviceDays,
  sermonLd,
  siteUrl,
  sitemapEntries,
  websiteLd,
} from "../Utilities/seo.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const BASE = "https://church.example";

const KABWATA = {
  name: "Kabwata Presbyterian Church",
  slug: "kabwata",
  address: "Plot 12, Burma Road, Lusaka",
  tagline: "A family — rooted in the Gospel",
  latitude: "-15.4400",
  longitude: "28.3000",
  contact_email: "kabwata@example.org",
  contact_phone: "+260 211 000 000",
  logo: null,
  hero_image: "https://cdn.example/hero.jpg",
  is_active: true,
  service_times: [
    { day: "Every Sunday", title: "Morning service", start_time: "09:00:00", end_time: "11:30:00" },
    { day: "Wednesdays", title: "Prayer", start_time: "17:30:00", end_time: null },
    { day: "Monday to Friday", title: "Morning prayer", start_time: "06:00:00", end_time: "06:30:00" },
    { day: "Once a month", title: "Fellowship", start_time: "14:00:00" },
  ],
};

test("the address comes from NEXT_PUBLIC_SITE_URL, or the Vercel one", () => {
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://upcz.org/" }), "https://upcz.org");
  assert.equal(siteUrl({}), "https://uniting-presbyterian-church-of-zamb-navy.vercel.app");
  // A path, a space or something that isn't web is ignored.
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://upcz.org/x" }), siteUrl({}));
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: "javascript:alert(1)" }), siteUrl({}));
  assert.equal(absoluteUrl("/contact", BASE), `${BASE}/contact`);
  assert.equal(absoluteUrl("contact", BASE), `${BASE}/contact`);
  assert.equal(absoluteUrl("https://x.example/a", BASE), "https://x.example/a");
});

test("a description is one plain line of at most 160 characters, cut at a word", () => {
  assert.equal(describe("  **Bold** words —  and _more_\n\nhere "), "Bold words, and more here");
  const long = describe("word ".repeat(60));
  assert.ok(long.length <= 160, long.length);
  assert.ok(long.endsWith("word…"), long);
  assert.equal(describe(null), "");
});

test("branch pages have their own titles, descriptions and canonical addresses", () => {
  const home = branchPageMeta(KABWATA);
  assert.equal(home.title, "Kabwata Presbyterian Church");
  assert.equal(home.alternates.canonical, "/kabwata");
  assert.match(home.description, /Plot 12, Burma Road, Lusaka/);
  assert.equal(home.openGraph, undefined, "a page's openGraph would replace the shared picture");
  assert.equal(branchPageMeta(KABWATA, { page: "sermons" }).title, "Sermons at Kabwata Presbyterian Church");
  assert.equal(branchPageMeta(KABWATA, { page: "sermons" }).alternates.canonical, "/kabwata/sermons");
  assert.equal(branchPageMeta(KABWATA, { page: "events" }).alternates.canonical, "/kabwata/projects-and-events");
  assert.equal(branchPageMeta(KABWATA, { page: "about" }).title, "About Kabwata Presbyterian Church");
  assert.ok(!/—/.test(branchPageMeta({ ...KABWATA, name: "A — B" }).title));
  for (const page of ["home", "sermons", "events", "about"]) {
    assert.ok(branchPageMeta(KABWATA, { page }).description.length <= 160, page);
  }
});

test("service days are read from the words staff type", () => {
  assert.deepEqual(serviceDays("Every Sunday"), ["Sunday"]);
  assert.deepEqual(serviceDays("Wednesdays"), ["Wednesday"]);
  assert.deepEqual(serviceDays("Monday to Friday"), ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
  assert.deepEqual(serviceDays("Mon - Wed"), ["Monday", "Tuesday", "Wednesday"]);
  assert.deepEqual(serviceDays("Tuesday and Thursday"), ["Tuesday", "Thursday"]);
  assert.deepEqual(serviceDays("Once a month"), []);
  assert.deepEqual(serviceDays("Sunrise service, Sundays"), ["Sunday"]);
  assert.deepEqual(serviceDays("Tue, Thurs and Sat"), ["Tuesday", "Thursday", "Saturday"]);
  assert.deepEqual(serviceDays(null), []);
});

test("a branch is a Church with its address, map point, contacts and services", () => {
  const ld = branchLd(KABWATA, { base: BASE, sameAs: ["https://www.facebook.com/kabwata"] });
  assert.equal(ld["@type"], "Church");
  assert.equal(ld["@id"], `${BASE}/kabwata#church`);
  assert.equal(ld.url, `${BASE}/kabwata`);
  assert.equal(ld.description, "A family, rooted in the Gospel");
  assert.deepEqual(ld.address, { "@type": "PostalAddress", streetAddress: "Plot 12, Burma Road, Lusaka", addressCountry: "ZM" });
  assert.deepEqual(ld.geo, { "@type": "GeoCoordinates", latitude: -15.44, longitude: 28.3 });
  assert.equal(ld.telephone, "+260 211 000 000");
  assert.equal(ld.image, "https://cdn.example/hero.jpg");
  assert.equal(ld.logo, undefined);
  assert.deepEqual(ld.parentOrganization, { "@id": `${BASE}/#church` });
  assert.deepEqual(ld.sameAs, ["https://www.facebook.com/kabwata"]);
  const hours = ld.openingHoursSpecification;
  assert.equal(hours.length, 3, "the monthly one has no day to name");
  assert.deepEqual(hours[0], { "@type": "OpeningHoursSpecification", dayOfWeek: ["https://schema.org/Sunday"], opens: "09:00", closes: "11:30" });
  assert.equal(hours[1].closes, undefined);
  assert.equal(hours[2].dayOfWeek.length, 5);

  // A branch without a map point or services leaves those out instead of sending zeros.
  const bare = branchLd({ name: "New branch", slug: "new", latitude: "0", longitude: "0", service_times: [] }, { base: BASE });
  for (const key of ["geo", "address", "openingHoursSpecification", "email", "sameAs"]) assert.equal(bare[key], undefined, key);
});

test("the church and the website are described once, on the home page", () => {
  const org = organizationLd({ base: BASE, email: "hello@upcz.org", phone: "+260 977 681 606", sameAs: ["https://www.youtube.com/@upcz"] });
  assert.equal(org["@type"], "Organization");
  assert.equal(org.name, CHURCH_NAME);
  assert.equal(org.logo, `${BASE}/crest.png`);
  assert.equal(org.email, "hello@upcz.org");
  assert.deepEqual(org.sameAs, ["https://www.youtube.com/@upcz"]);
  assert.equal(organizationLd({ base: BASE }).sameAs, undefined);
  const site = websiteLd({ base: BASE });
  assert.equal(site["@type"], "WebSite");
  assert.deepEqual(site.publisher, { "@id": `${BASE}/#church` });
  assert.ok(existsSync(new URL("../public/crest.png", import.meta.url)), "the logo the church's data points to");
});

test("only Facebook and YouTube count as the church's own profiles", () => {
  const links = [
    { kind: "facebook", href: "https://www.facebook.com/upcz" },
    { kind: "whatsapp", href: "https://chat.whatsapp.com/abc" },
    { kind: "youtube", href: "https://www.youtube.com/@upcz" },
  ];
  assert.deepEqual(profileLinks(links), ["https://www.facebook.com/upcz", "https://www.youtube.com/@upcz"]);
  assert.deepEqual(profileLinks(), []);
});

test("a sermon is a VideoObject with its picture, date and length", () => {
  const sermon = {
    title: "Grace — and truth",
    description: "",
    series: "John",
    reference_verse: "John 1:14",
    video_id: "dQw4w9WgXcQ",
    duration: "PT45M12S",
    preached_at: "2026-12-06T09:00:00+02:00",
    is_live: false,
  };
  const ld = sermonLd(sermon, KABWATA, { base: BASE });
  assert.equal(ld["@type"], "VideoObject");
  assert.equal(ld.name, "Grace, and truth");
  assert.equal(ld.description, "John. John 1:14");
  assert.deepEqual(ld.thumbnailUrl, ["https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"]);
  assert.equal(ld.uploadDate, "2026-12-06T09:00:00+02:00");
  assert.equal(ld.duration, "PT45M12S");
  assert.equal(ld.embedUrl, "https://www.youtube.com/embed/dQw4w9WgXcQ");
  assert.equal(ld.url, `${BASE}/kabwata/sermons/dQw4w9WgXcQ`);
  assert.equal(sermonLd({ ...sermon, duration: "" }, KABWATA, { base: BASE }).duration, undefined);
  assert.equal(sermonLd({ ...sermon, is_live: true }, KABWATA), null, "a live stream needs broadcast times");
  assert.equal(sermonLd({ ...sermon, video_id: "../x" }, KABWATA), null);
});

test("an event has its start and end in Zambia's time and a place", () => {
  const activity = {
    title: "Youth camp",
    date: "2027-01-09",
    start_time: "08:00:00",
    end_time: "16:00:00",
    details: "Bring a Bible.",
    location: "Church hall",
    photos: [{ url: "https://cdn.example/camp.jpg" }],
  };
  const ld = eventLd(activity, KABWATA, { base: BASE });
  assert.equal(ld["@type"], "Event");
  assert.equal(ld.startDate, "2027-01-09T08:00:00+02:00");
  assert.equal(ld.endDate, "2027-01-09T16:00:00+02:00");
  assert.equal(ld.location.name, "Church hall");
  assert.equal(ld.location.address.streetAddress, "Church hall, Plot 12, Burma Road, Lusaka");
  assert.deepEqual(ld.image, ["https://cdn.example/camp.jpg"]);
  assert.equal(ld.url, `${BASE}/kabwata/projects-and-events`);
  const allDay = eventLd({ title: "Open day", date: "2027-02-01" }, KABWATA, { base: BASE });
  assert.equal(allDay.startDate, "2027-02-01");
  assert.equal(allDay.endDate, undefined);
  assert.equal(allDay.location.name, "Kabwata Presbyterian Church");
  assert.equal(eventLd({ title: "x", date: "soon" }, KABWATA), null);
});

test("breadcrumbs list the way down from the home page", () => {
  const trail = branchTrail(KABWATA, [{ name: "Sermons", path: "/kabwata/sermons" }], { base: BASE });
  assert.deepEqual(
    trail.itemListElement.map((i) => [i.position, i.name, i.item]),
    [
      [1, "Home", `${BASE}/`],
      [2, "Kabwata Presbyterian Church", `${BASE}/kabwata`],
      [3, "Sermons", `${BASE}/kabwata/sermons`],
    ],
  );
  assert.equal(breadcrumbLd([], { base: BASE }).itemListElement.length, 0);
});

test("structured data can't close its script tag early", () => {
  const text = jsonLd({ name: "</script><script>alert(1)</script>" });
  assert.ok(!text.includes("</script>"));
  assert.deepEqual(JSON.parse(text), { name: "</script><script>alert(1)</script>" });
});

test("the sitemap lists the national pages, each active branch and its sermons", () => {
  const entries = sitemapEntries({
    base: BASE,
    branches: [KABWATA, { slug: "closed", is_active: false }, { slug: "../bad" }, { ...KABWATA }],
    sermons: {
      kabwata: [
        { video_id: "dQw4w9WgXcQ", preached_at: "2026-12-06T09:00:00+02:00" },
        { video_id: "dQw4w9WgXcQ", preached_at: "2026-12-06T09:00:00+02:00" },
        { video_id: "LIVEstream01", is_live: true },
        { video_id: "" },
      ],
    },
  });
  const urls = entries.map((e) => e.url);
  assert.deepEqual(urls, [
    `${BASE}/`,
    `${BASE}/find-a-branch`,
    `${BASE}/contact`,
    `${BASE}/privacy`,
    `${BASE}/kabwata`,
    `${BASE}/kabwata/sermons`,
    `${BASE}/kabwata/projects-and-events`,
    `${BASE}/kabwata/about`,
    `${BASE}/kabwata/sermons/dQw4w9WgXcQ`,
  ]);
  assert.equal(entries[0].priority, 1);
  assert.equal(entries.at(-1).lastModified.toISOString(), "2026-12-06T07:00:00.000Z");
  assert.ok(entries.slice(0, -1).every((e) => !("lastModified" in e)), "only sermons have a real date");
  assert.ok(!urls.some((u) => u.includes("dashboard")));
  // With the API down it still lists the national pages.
  assert.equal(sitemapEntries({ base: BASE }).length, 4);
});

test("robots.txt keeps search engines out of the dashboard and points to the sitemap", () => {
  const robots = robotsRules({ base: BASE });
  assert.deepEqual(robots.rules, [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/calendar/"] }]);
  assert.equal(robots.sitemap, `${BASE}/sitemap.xml`);
});

test("the site's files for search engines and link previews are in place", () => {
  for (const path of ["app/robots.js", "app/sitemap.js", "app/manifest.js", "app/opengraph-image.js", "app/[branch]/opengraph-image.js"]) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  }
  for (const path of ["assets/og/cormorant-garamond-latin-600-normal.woff", "assets/og/cormorant-garamond-latin-700-normal.woff", "assets/og/crest.png"]) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  }
  const root = read("app/layout.js");
  assert.match(root, /metadataBase: new URL\(siteUrl\(\)\)/);
  assert.match(root, /template: `%s \| \$\{CHURCH_NAME\}`/);
  assert.match(root, /GOOGLE_SITE_VERIFICATION/);
  assert.doesNotMatch(root, /alternates/, "a canonical in the root layout would point every page at the home page");
  assert.match(read("app/dashboard/layout.js"), /index: false, follow: false/);
  // A layout with its own title has to name the pattern again, or the pages below lose it.
  assert.match(read("app/[branch]/layout.js"), /template: `%s \| \$\{CHURCH_NAME\}`/);
  assert.match(read("app/dashboard/layout.js"), /absolute: "Staff dashboard \| UPCZ", template: "%s \| UPCZ"/);
});

test("every public page names its own canonical address and the sermon page its video", () => {
  const pages = {
    "app/(national)/page.js": /canonical: "\/"/,
    "app/(national)/find-a-branch/page.js": /canonical: "\/find-a-branch"/,
    "app/(national)/contact/page.js": /canonical: "\/contact"/,
    "app/(national)/privacy/page.js": /canonical: "\/privacy"/,
    "app/[branch]/page.js": /page: "home"/,
    "app/[branch]/about/page.js": /page: "about"/,
    "app/[branch]/sermons/page.js": /page: "sermons"/,
    "app/[branch]/projects-and-events/page.js": /page: "events"/,
    "app/[branch]/sermons/[videoId]/page.js": /canonical: path/,
  };
  for (const [path, pattern] of Object.entries(pages)) assert.match(read(path), pattern, path);
  const sermon = read("app/[branch]/sermons/[videoId]/page.js");
  assert.match(sermon, /sermonLd\(/);
  assert.match(sermon, /type: "video\.other"/);
  assert.match(read("app/(national)/facebook-data-deletion/page.js"), /robots: \{ index: false \}/);
});
