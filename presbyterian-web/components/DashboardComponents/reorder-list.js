"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { reorderBranchContent } from "@/app/dashboard/content-actions";
import { rowBadges, rowSummary, rowTitle } from "@/Utilities/branchContent.mjs";

function itemLabel(sectionName, row) {
  const title = rowTitle(row);
  if (sectionName === "ministers" && title && !/^Rev\b/i.test(title)) {
    return `Rev ${title}`;
  }
  return title;
}

// Reorderable list for Ministers and Service times (T15, U-42):
// Move up / Move down icon buttons replace manual numeric ordering.
export default function ReorderList({ branch, sectionName, base, initialRows }) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();

  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const previous = rows;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    const label = itemLabel(sectionName, moved);
    setRows(next);
    setError(null);
    setStatus(`Moved ${label} ${delta < 0 ? "up" : "down"}.`);

    start(async () => {
      const result = await reorderBranchContent(branch, sectionName, next.map((r) => r.id));
      if (result.signedOut) return window.location.assign("/dashboard/login");
      if (!result.ok) {
        setRows(previous);
        setStatus("");
        setError(result.error || "The order couldn't be saved.");
        return;
      }
      router.refresh();
    });
  };

  return (
    <>
      {error && <p className="dash-error" role="alert">{error}</p>}
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      <ul className="dash-rows dash-reorder-rows">
        {rows.map((row, index) => {
          const label = itemLabel(sectionName, row);
          const badges = rowBadges(sectionName, row);
          const summary = rowSummary(sectionName, row, { first: index === 0 });
          const canMoveUp = rows.length > 1 && index > 0;
          const canMoveDown = rows.length > 1 && index < rows.length - 1;
          return (
            <li key={row.id} className="dash-reorder-row">
              <Link href={`${base}/${row.id}`} prefetch={false} className="dash-reorder-link">
                <span className="dash-row-title">{rowTitle(row)}</span>
                <span className="dash-row-meta">
                  {badges.map(({ text, tone }) => (
                    <span key={text} className={`dash-badge dash-badge-${tone}`}>{text}</span>
                  ))}
                  {summary}
                </span>
              </Link>
              {rows.length > 1 && (
                <div className="dash-reorder-controls">
                  {canMoveUp && (
                    <button
                      type="button"
                      className="dash-reorder-btn"
                      aria-label={`Move ${label} up`}
                      title={`Move ${label} up`}
                      disabled={pending}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                      <span className="dash-reorder-tip" aria-hidden="true">Move up</span>
                    </button>
                  )}
                  {canMoveDown && (
                    <button
                      type="button"
                      className="dash-reorder-btn"
                      aria-label={`Move ${label} down`}
                      title={`Move ${label} down`}
                      disabled={pending}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={16} aria-hidden="true" />
                      <span className="dash-reorder-tip" aria-hidden="true">Move down</span>
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
