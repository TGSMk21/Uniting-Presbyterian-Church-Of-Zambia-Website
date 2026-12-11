// Shared empty state (T15, U-40): left-aligned, no dashed box, plain title,
// optional one-sentence explanation, and optional single action.
export default function EmptyState({ title, children = null, action = null }) {
  return (
    <div className="dash-empty">
      <h2 className="dash-subheading">{title}</h2>
      {children && <p className="dash-text">{children}</p>}
      {action && <div className="dash-empty-action">{action}</div>}
    </div>
  );
}
