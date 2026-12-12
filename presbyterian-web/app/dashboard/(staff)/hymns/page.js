import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AutoSubmit from "@/components/DashboardComponents/auto-submit";
import EmptyState from "@/components/DashboardComponents/empty-state";
import PageHeader from "@/components/DashboardComponents/page-header";
import { HYMN_COLLECTIONS, hymnMeta } from "@/Utilities/hymnText.mjs";
import { requireStaff, staffRequest } from "../../session";

export const metadata = { title: "Hymns · Dashboard" };

const PAGE_SIZE = 50;
const SAVED = { added: "Hymn added.", changed: "Hymn saved.", deleted: "Hymn deleted." };
const VALID_COLLECTIONS = new Set(HYMN_COLLECTIONS.map((c) => c.value));

// The hymn collections are church-wide and superuser-only (MOBILE_APP_PLAN.md, Phase 6; T16 U-29).
export default async function HymnsPage({ searchParams }) {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();

  const query = await searchParams;
  const collection = VALID_COLLECTIONS.has(query?.collection ?? "") ? query.collection : "";
  const search = String(query?.q ?? "").trim().slice(0, 100);
  const requestedPage = Math.max(1, Number.parseInt(query?.page ?? "1", 10) || 1);
  const saved = Object.hasOwn(SAVED, query?.saved ?? "") ? SAVED[query.saved] : null;

  const { status, data } = await staffRequest("/staff-hymns/");
  if (status === 401) redirect("/dashboard/login");
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  const allHymns = Array.isArray(data) ? data : [];
  const counts = { all: allHymns.length, tumbuka: 0, chewa: 0, english: 0 };
  for (const h of allHymns) {
    if (Object.hasOwn(counts, h.collection)) counts[h.collection] += 1;
  }

  const needle = search.toLowerCase();
  const filtered = allHymns
    .filter((h) => !collection || h.collection === collection)
    .filter((h) => !needle || h.title.toLowerCase().includes(needle) || String(h.number).includes(needle));

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const link = (extra) => {
    const params = new URLSearchParams();
    const nextCollection = "collection" in extra ? extra.collection : collection;
    const nextSearch = "q" in extra ? extra.q : search;
    const nextPage = "page" in extra ? extra.page : 1;
    if (nextCollection) params.set("collection", nextCollection);
    if (nextSearch) params.set("q", nextSearch);
    if (nextPage > 1) params.set("page", String(nextPage));
    const text = params.toString();
    return text ? `/dashboard/hymns?${text}` : "/dashboard/hymns";
  };

  const emptyUnfiltered = allHymns.length === 0 && !collection && !search;
  const newHref = collection ? `/dashboard/hymns/new?collection=${collection}` : "/dashboard/hymns/new";

  return (
    <main className="dash-main">
      <PageHeader
        title="Hymns"
        lede="The three hymn collections the app shows. Every change is recorded in Change history."
        actions={
          <>
            {!emptyUnfiltered && (
              <Link href={newHref} className="btn-primary" prefetch={false}>New hymn</Link>
            )}
            <Link href="/dashboard/hymns/import" className="btn-ghost" prefetch={false}>Add many hymns</Link>
          </>
        }
      />

      {saved && <p className="dash-notice" role="status">{saved}</p>}

      {!emptyUnfiltered && (
        <>
          <nav className="dash-tabs" aria-label="Hymn collections">
            <Link href={link({ collection: "", page: 1 })} prefetch={false} aria-current={!collection ? "page" : undefined}>
              All {counts.all}
            </Link>
            {HYMN_COLLECTIONS.map(({ value, shortLabel }) => (
              <Link
                key={value}
                href={link({ collection: value, page: 1 })}
                prefetch={false}
                aria-current={collection === value ? "page" : undefined}
              >
                {shortLabel} {counts[value]}
              </Link>
            ))}
          </nav>

          <AutoSubmit action="/dashboard/hymns" className="dash-hymn-search" role="search">
            {collection && <input type="hidden" name="collection" value={collection} />}
            <label className="dash-field">
              <span className="sr-only">Search hymns</span>
              <input
                type="search"
                name="q"
                defaultValue={search}
                maxLength={100}
                placeholder="Search by title or number"
              />
            </label>
            {search && (
              <Link href={link({ q: "", page: 1 })} className="dash-link" prefetch={false}>
                Show everything
              </Link>
            )}
          </AutoSubmit>
        </>
      )}

      {emptyUnfiltered ? (
        <EmptyState
          title="No hymns yet"
          action={<Link href="/dashboard/hymns/new" className="btn-primary" prefetch={false}>Add the first hymn</Link>}
        >
          Add a hymn, or paste several at once with Add many hymns.
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState title="No hymns match">
          {search ? "Try a different title or number." : "There are no hymns in this collection yet."}
        </EmptyState>
      ) : (
        <ul className="dash-rows dash-hymn-rows">
          {rows.map((hymn) => (
            <li key={hymn.id}>
              <Link href={`/dashboard/hymns/${hymn.id}`} prefetch={false} className="dash-hymn-row">
                <span className="dash-hymn-num">{hymn.number}</span>
                <span className="dash-hymn-body">
                  <span className="dash-row-title">{hymn.title}</span>
                  <span className="dash-row-meta">{hymnMeta(hymn)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="dash-pager" aria-label="More">
          {page > 1 ? <Link href={link({ page: page - 1 })} prefetch={false}>← Previous</Link> : <span />}
          <span>Page {page} of {totalPages}</span>
          {page < totalPages ? <Link href={link({ page: page + 1 })} prefetch={false}>Next →</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
