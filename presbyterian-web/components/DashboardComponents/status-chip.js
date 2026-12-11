// Shared status chip (T15, U-44, U-31): always shows visible text alongside
// its tone colour (danger, warning, neutral, info).
const TONES = new Set(["danger", "warning", "neutral", "info", "success"]);

export default function StatusChip({ tone = "neutral", children, className = "" }) {
  const safeTone = TONES.has(tone) ? tone : "neutral";
  const classes = className
    ? `dash-badge dash-badge-${safeTone} ${className}`
    : `dash-badge dash-badge-${safeTone}`;
  return <span className={classes}>{children}</span>;
}
