import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// Shared dashboard page header (T15, U-37): optional back link, context line,
// the page's single h1, optional one-sentence lede, and actions (right on
// desktop, below the lede on phones).
export default function PageHeader({ back = null, context = null, title, lede = null, actions = null }) {
  return (
    <header className="dash-header">
      {back && (
        <Link href={back.href} className="dash-back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{back.label}</span>
        </Link>
      )}
      <div className="dash-header-row">
        <div className="dash-header-main">
          {context && <p className="dash-header-context">{context}</p>}
          <h1 className="dash-heading">{title}</h1>
          {lede && <p className="dash-text dash-header-lede">{lede}</p>}
        </div>
        {actions && <div className="dash-header-actions">{actions}</div>}
      </div>
    </header>
  );
}
