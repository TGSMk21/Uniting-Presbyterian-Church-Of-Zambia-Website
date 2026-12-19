# T41 report: search engines and link previews

## Result

- **Every public page has its own title, description and canonical address.** Branch pages are
  no longer all called the same thing:
  - "Sermons at Kabwata Presbyterian Church | Uniting Presbyterian Church In Zambia";
  - "About Kabwata Presbyterian Church | ...", and so on.

  The contact page now has a title, and titles no longer contain em dashes.
- **`/sitemap.xml`** lists the national pages, every active branch's four pages and each branch's
  newest 100 sermons. **`/robots.txt`** keeps search engines out of the dashboard and the private
  calendar files, and points to the sitemap. Before, both returned "not found".
- **Structured data** tells Google:
  - what the church is;
  - where each branch is and when its services are;
  - what each sermon video is;
  - when and where upcoming events are;
  - the trail from the home page.
- **Link previews**: sharing the website on WhatsApp or Facebook now shows a picture:
  - the church's card;
  - a branch's card with its name and address;
  - the sermon's YouTube picture.
- **A web app manifest**, the browser bar colour in light and dark, and the Google check tag
  ready for the owner's code.
- The dashboard's titles are shorter ("Hymns · Dashboard | UPCZ") and it stays out of search
  results.

## Tests

- **Website**: all 433 tests pass, 15 of them new in `tests/seo.test.mjs`:
  - the site's address, and that only a plain web address is accepted;
  - descriptions are plain, one line, at most 160 characters;
  - each branch page's title, description and canonical;
  - reading service days from free text, including "Monday to Friday", and never taking "month"
    for Monday;
  - the Church data: address, map point (left out at 0, 0), contacts, hours, pages;
  - the church and the website on the home page;
  - only Facebook and YouTube counted as the church's profiles (a WhatsApp invite is not);
  - sermons as videos: live streams and odd video ids left out;
  - events in Zambia's time, with and without times;
  - breadcrumbs;
  - structured data that can't close its script tag early;
  - the sitemap: closed branches, bad addresses, repeats and live streams left out, only
    sermons dated, the national pages kept when the API is down;
  - the robots rules;
  - the files being in place, and every public page naming its canonical.

  The em dash test now covers page titles. Lint has no errors (only the existing picture
  warnings).
- **Build**: `next build` passes. Both picture routes include their font and crest files in the
  build's file list, so they work on Vercel.
- **The built site against the real API on a local database**, with sample branches, sermons,
  events and service times, and `NEXT_PUBLIC_SITE_URL` and `GOOGLE_SITE_VERIFICATION` set:
  - 14 pages read back. Each title, description, canonical, preview tag and verification tag was
    checked, and each piece of structured data parsed;
  - the sitemap: the right pages, the closed branch and the live stream left out, dates only on
    sermons;
  - the robots file, the manifest, and both pictures, including a long branch name;
  - seven pages opened in a browser without page errors. The only console messages were from
    hosts this test machine can't reach: Vercel's visit counter, map tiles and YouTube.

## Found and fixed while checking

- "Once a month" was read as a Monday service. Day names now have to be whole words or their
  short forms.
- The branch layout's own title stopped the site-wide title pattern reaching the branch's
  sermons, about and events pages, so their titles lost the church's name. The layout now
  passes the pattern on.
- The dashboard's title would have said the church's name twice. It now says "| UPCZ".
- A page that set its own preview settings would have dropped the shared picture. Pages now
  leave the preview to the layout, except the sermon page, which uses its YouTube picture.
- The sitemap stamped every page "changed now", which teaches search engines to ignore dates. Only
  sermons carry a date now.
- The church's name above the title on the preview picture wrapped onto two lines. It now fits
  on one.

## Waiting on the owner

See "For the owner" in `docs/tasks/T41-seo.md`:
- Search Console with `GOOGLE_SITE_VERIFICATION` in Vercel, then submit the sitemap;
- Bing;
- `NEXT_PUBLIC_SITE_URL` once there is a church domain;
- each branch's address, map point and service times on the dashboard;
- a Google Business Profile for each branch.

## Not done

- No pages in other languages: the website is in English only.
- Sermons beyond each branch's newest 100 are not in the sitemap. Search engines still reach them
  through the sermons pages.
