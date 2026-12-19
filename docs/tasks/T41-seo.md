# T41: search engines and link previews (SEO)

Asked for by the owner on 19 December 2026, after T40: "I need you to do the SEO".

Before T41 the public website told search engines very little:
- there was no `robots.txt`, no sitemap and no canonical addresses;
- every page of a branch shared the branch's one title (with an em dash in it), so its sermons,
  about and events pages looked the same in results;
- the contact page had no title of its own;
- a shared link showed no picture;
- Google had no structured data about the church, its branches, sermons or events.

T41 is website only (`presbyterian-web/`). The app and the server are unchanged.

## What the website now says about itself

**Titles and descriptions** (`Utilities/seo.mjs`, each page's `metadata` or `generateMetadata`):
- The root layout writes the title as "<page> | Uniting Presbyterian Church In Zambia". The home
  page keeps the name alone.
- Branch pages:
  - "Kabwata Presbyterian Church";
  - "Sermons at Kabwata Presbyterian Church";
  - "Projects and events at Kabwata Presbyterian Church";
  - "About Kabwata Presbyterian Church".

  A later page of sermons adds ", page 2".
- A sermon's page: "<sermon title>, <branch>". Its description is the sermon's description, or
  its series and verse.
- National pages: "Find a branch near you", "Contact us", "Privacy policy for the UPCZ app" and
  "Facebook data deletion".
- Descriptions are one plain line of at most 160 characters, cut at a word, without markup or
  dashes.
- The dashboard says "Staff dashboard | UPCZ" or "Hymns · Dashboard | UPCZ" and stays out of
  results, as before.

**Canonical addresses**: every public page names its own full address, so search engines don't
count `?utm=...` copies or the old `/projects-and-activities` address as separate pages. The
address comes from `NEXT_PUBLIC_SITE_URL`, or the Vercel address until that is set.

**`/robots.txt`**: everything public may be read; `/dashboard` and the private calendar files
(`/calendar/`) may not. It points to the sitemap.

**`/sitemap.xml`**:
- the home page, find a branch, contact and privacy;
- each active branch's home, sermons, projects and events, and about pages;
- each branch's newest 100 sermons, dated by when they were preached. Live streams are left out.

It is rebuilt at most once an hour. If the API is down, it still lists the national pages. Only
sermons carry dates: a date that changes on every visit teaches search engines to ignore them.

**Structured data** (schema.org JSON-LD, which Google reads and people never see):

| Page | What it describes |
| --- | --- |
| Home | The church as an Organization (name, UPCZ, crest, email, phone, Facebook and YouTube pages) and the website |
| A branch's home | The branch as a Church: address, map point, email, phone, banner photo, service times as opening hours, its Facebook and YouTube pages, part of the church |
| A sermon | A VideoObject: title, description, YouTube picture, date, length, the embed address. A live stream is left out, because Google wants broadcast times for those |
| Projects and events | Each upcoming event (up to 20): start and end in Zambia's time (UTC+2), the place and address, details, first photo, the branch as organiser |
| About, sermons, events, a sermon | The trail Home > branch > page, shown under the result |

Service times are typed freely ("Every Sunday", "Wednesdays", "Monday to Friday"). The days are
read from the words, including "to" ranges. A time with no day in it ("Once a month") is left out
of the opening hours, never guessed.

**Link previews** (WhatsApp, Facebook, messages):
- the church's picture for national pages;
- a branch's picture with its name and address for branch pages;
- the YouTube picture for a sermon.

The pictures are drawn like the page banners: the navy to red sweep, the crest on a cream tile,
Cormorant Garamond. The font and crest files are in `presbyterian-web/assets/og/`.

**A web app manifest** (`/manifest.webmanifest`): "Uniting Presbyterian Church In Zambia",
short name UPCZ, the crest icons, cream and navy. The browser's bar takes the page colour in
light and dark.

## Files

- `Utilities/seo.mjs`:
  - the site's address, titles and descriptions;
  - the structured data builders;
  - the sitemap and robots rules.
- `app/robots.js`, `app/sitemap.js`, `app/manifest.js`, `app/opengraph-image.js`,
  `app/[branch]/opengraph-image.js`.
- `components/UniversalComponents/json-ld.js` and `social-card.js`.
- Titles, descriptions and canonicals:
  - `app/layout.js`, `app/[branch]/layout.js`, `app/dashboard/layout.js`;
  - every public page.
- `tests/seo.test.mjs`. `tests/noEmDashes.test.mjs` now checks page titles too.

## How it was checked

- 15 new website tests, and the em dash check now covers titles. All 433 website tests pass;
  lint has no errors.
- `next build` passes. The two picture routes carry their font and crest files in the build's
  file list, so they work on Vercel.
- The built site against a local copy of the API with sample branches, sermons and events:
  - every page's title, description, canonical, preview tags and structured data were read back
    and parsed;
  - the sitemap, robots file, manifest and both pictures were fetched and looked at;
  - pages opened in a browser without page errors.

## For the owner

1. **Google Search Console** (free): go to search.google.com/search-console and add the website
   as a "URL prefix" property, using the address people visit.
   - Choose "HTML tag" and copy only the code inside `content="..."`.
   - In Vercel, open the project's Settings, Environment Variables, and add
     `GOOGLE_SITE_VERIFICATION` with that code for Production.
   - Redeploy, then press Verify in Search Console.
   - Under Sitemaps, submit `sitemap.xml`.
2. **Bing Webmaster Tools** (free, also feeds DuckDuckGo): sign in at bing.com/webmasters and
   choose "Import from Google Search Console".
3. **Your own domain**: if the church gets one (for example `upcz.org`), add it in Vercel. Then:
   - set `NEXT_PUBLIC_SITE_URL` to `https://upcz.org`;
   - redeploy;
   - add the new address in Search Console too.

   Every canonical address, the sitemap and the previews follow it.
4. **Branch details on the dashboard**: Google can only show what is filled in. Give each branch:
   - its street address;
   - its point on the map;
   - its phone and email;
   - its service times, with the day in words ("Every Sunday");
   - its Facebook page and YouTube channel.

   Today the live branches have no service times and the address "Lusaka, Zambia".
5. **Google Business Profile** for each branch (free, at business.google.com): this is what puts a
   branch on Google Maps and in "church near me" results. Use the same name, address and phone as
   the website, choose the category "Presbyterian church", and put the branch's page
   (for example `/kabwata`) as its website.
6. **Check it** after a few days: Search Console shows which pages are indexed. Google's Rich
   Results Test (search.google.com/test/rich-results) shows the structured data it reads on a page.
