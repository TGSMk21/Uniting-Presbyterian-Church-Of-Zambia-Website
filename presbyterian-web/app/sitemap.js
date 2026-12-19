import { getBranches, getSermons } from "@/Services/api";
import { sitemapEntries } from "@/Utilities/seo.mjs";

// /sitemap.xml (T41): every public page, so search engines find each branch and sermon. Built
// again at most once an hour; if the API is down it still lists the national pages.
export const revalidate = 3600;

const SERMON_PAGES = 5; // 20 a page: the newest 100 sermons of each branch.

async function branchSermons(slug) {
  const all = [];
  for (let page = 1; page <= SERMON_PAGES; page += 1) {
    const data = await getSermons(slug, page);
    all.push(...(data?.results ?? []));
    if (!data?.next) break;
  }
  return all;
}

export default async function sitemap() {
  const data = await getBranches();
  const branches = (data?.results ?? []).filter((b) => b?.is_active !== false);
  const lists = await Promise.all(branches.map((b) => branchSermons(b.slug)));
  const sermons = Object.fromEntries(branches.map((b, i) => [b.slug, lists[i]]));
  return sitemapEntries({ branches, sermons });
}
