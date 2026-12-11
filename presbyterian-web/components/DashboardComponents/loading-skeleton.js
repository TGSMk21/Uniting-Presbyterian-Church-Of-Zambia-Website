// Flat loading skeleton in the shape of PageHeader plus three list rows (T15, U-39).
// Uses a flat --d-neutral-bg ground with no shimmer animation.
export default function LoadingSkeleton() {
  return (
    <main className="dash-main" aria-busy="true" aria-label="Loading">
      <div className="dash-header" aria-hidden="true">
        <div className="dash-header-text">
          <div className="dash-skeleton-block dash-skeleton-title" />
          <div className="dash-skeleton-block dash-skeleton-lede" />
        </div>
      </div>
      <ul className="dash-rows dash-skeleton-rows" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <li key={index} className="dash-skeleton-row">
            <div className="dash-skeleton-block dash-skeleton-row-title" />
            <div className="dash-skeleton-block dash-skeleton-row-meta" />
          </li>
        ))}
      </ul>
    </main>
  );
}
