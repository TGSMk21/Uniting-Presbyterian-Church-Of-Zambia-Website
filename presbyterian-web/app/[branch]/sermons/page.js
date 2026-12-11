import RichText from "@/components/UniversalComponents/rich-text";
import { getBranch, getPageContent, getSermons } from "@/Services/api";
import { pageFields } from "@/Utilities/pageContent.mjs";
import { longDate, shortDate } from "@/Utilities/dates.mjs";

export const revalidate = 3600;

export default async function Sermons({ params, searchParams }) {
  const { branch } = await params;
  const page = Math.max(1, parseInt((await searchParams)?.page, 10) || 1);
  const [branchData, data, content] = await Promise.all([
    getBranch(branch),
    getSermons(branch, page),
    getPageContent(branch),
  ]);
  const f = pageFields("branch", "sermons", content?.pages?.sermons, { branchName: branchData?.name });
  const archives = data?.results || [];
  const live = archives.find((s) => s.is_live);
  const featured = !live && page === 1 ? archives[0] || null : null;
  const earlier = featured
    ? archives.slice(1)
    : live
      ? archives.filter((s) => s.id !== live.id)
      : archives;

  return (
    <div className="container mx-auto max-w-full overflow-hidden min-w-full min-h-screen w-full">
      <section className="page-banner">
        <div className="page-banner-inner">
          <h1>
            <RichText text={f.banner_title} />
          </h1>
          {f.banner_text && <p className="page-banner-desc">{f.banner_text}</p>}
        </div>
      </section>

      <section className="sermons-content">
        <div className="sermons-inner">
          {live && (
            <div className="live-card">
              <div>
                <div className="live-indicator">
                  <span className="live-dot" aria-hidden="true" />
                  Live now
                </div>
                <h2 className="live-title">{live.title}</h2>
                <a className="live-cta" href={`/${branch}/sermons/${live.video_id}`}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Watch live
                </a>
              </div>
              <div className="live-info">
                {live.series && (
                  <div className="live-info-item">
                    <div className="live-info-label">Series</div>
                    <div className="live-info-value">{live.series}</div>
                  </div>
                )}
                {live.reference_verse && (
                  <div className="live-info-item">
                    <div className="live-info-label">Reference</div>
                    <div className="live-info-value">{live.reference_verse}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {featured && (
            <article className="sermon-feature">
              {featured.video_id && (
                <a href={`/${branch}/sermons/${featured.video_id}`} className="sermon-feature-thumb" aria-label={`Watch ${featured.title}`}>
                  <img
                    src={`https://img.youtube.com/vi/${featured.video_id}/hqdefault.jpg`}
                    alt={featured.title}
                  />
                </a>
              )}
              <div className="sermon-feature-body">
                {featured.series && <div className="archive-series">{featured.series}</div>}
                <h2 className="sermon-feature-title">{featured.title}</h2>
                {(featured.preached_at || featured.preacher || featured.minister_name) && (
                  <p className="sermon-feature-meta">
                    {[
                      featured.preached_at ? longDate(featured.preached_at) : "",
                      featured.preacher || featured.minister_name || "",
                    ].filter(Boolean).join(", ")}
                  </p>
                )}
                <a className="btn-primary sermon-feature-cta" href={`/${branch}/sermons/${featured.video_id}`}>
                  Watch
                </a>
              </div>
            </article>
          )}

          {earlier.length > 0 && (
            <>
              <div className="section-header" id="archive">
                <div>
                  <h2 className="section-title"><RichText text={f.archive_title} /></h2>
                </div>
              </div>

              <div className="archive-grid">
                {earlier.map((item, index) => (
                  <a key={item.id || index} href={`/${branch}/sermons/${item.video_id}`} className="archive-card">
                    <div className="archive-thumb">
                      {item.video_id && (
                        <img src={`https://img.youtube.com/vi/${item.video_id}/mqdefault.jpg`} alt={item.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      )}
                    </div>
                    <div className="archive-body">
                      {item.series && <div className="archive-series">{item.series}</div>}
                      <h3 className="archive-title">{item.title}</h3>
                      <div className="archive-meta">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                          <line x1="16" y1="2" x2="16" y2="6" />
                          <line x1="8" y1="2" x2="8" y2="6" />
                          <line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                        {item.preached_at ? shortDate(item.preached_at) : ""}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </>
          )}

          {archives.length === 0 && (
            <p className="pa-empty">No sermons have been published yet.</p>
          )}

          {(data?.previous || data?.next) && (
            <nav className="archive-pager" style={{ display: "flex", justifyContent: "space-between", marginTop: "2.5rem" }}>
              {data.previous ? <a className="btn-ghost" href={`/${branch}/sermons?page=${page - 1}#archive`}>← Newer sermons</a> : <span />}
              {data.next && <a className="btn-ghost" href={`/${branch}/sermons?page=${page + 1}#archive`}>Older sermons →</a>}
            </nav>
          )}
        </div>
      </section>
    </div>
  );
}
