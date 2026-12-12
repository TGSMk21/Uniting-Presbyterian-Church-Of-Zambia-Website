"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { reorderBranchContent } from "@/app/dashboard/content-actions";
import { rowBadges, rowSummary, rowTitle } from "@/Utilities/branchContent.mjs";

// The row's own title, as staff typed it. Never add a title (such as "Rev") they didn't write.
function itemLabel(sectionName, row) {
  return rowTitle(row);
}

// Reorderable list for Ministers and Service times (T15, U-42):
// Move up / Move down icon buttons replace manual numeric ordering.
export default function ReorderList({ branch, sectionName, base, initialRows }) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  // After a move, keep keyboard focus on the moved row: on the same arrow if it still has one,
  // otherwise on the other arrow (a row moved to the top has no "Move up").
  const buttons = useRef(new Map());
  const refocusRef = useRef(null);

  useEffect(() => {
    const target = refocusRef.current;
    if (!target) return;
    refocusRef.current = null;
    const { id, dir } = target;
    const other = dir === "up" ? "down" : "up";
    (buttons.current.get(`${id}:${dir}`) || buttons.current.get(`${id}:${other}`))?.focus();
  }, [rows]);

  const setButton = (key) => (node) => {
    if (node) buttons.current.set(key, node);
    else buttons.current.delete(key);
  };

  const move = (index, delta) => {
    if (pending) return;
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const previous = rows;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    const label = itemLabel(sectionName, moved);
    refocusRef.current = { id: moved.id, dir: delta < 0 ? "up" : "down" };
    setRows(next);
    setError(null);
    setStatus(`Moved ${label} ${delta < 0 ? "up" : "down"}.`);

    start(async () => {
      const result = await reorderBranchContent(branch, sectionName, next.map((r) => r.id));
      if (result.signedOut) return window.location.assign("/dashboard/login");
      if (!result.ok) {
        refocusRef.current = { id: moved.id, dir: delta < 0 ? "up" : "down" };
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
                      ref={setButton(`${row.id}:up`)}
                      aria-label={`Move ${label} up`}
                      title={`Move ${label} up`}
                      aria-disabled={pending || undefined}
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
                      ref={setButton(`${row.id}:down`)}
                      aria-label={`Move ${label} down`}
                      title={`Move ${label} down`}
                      aria-disabled={pending || undefined}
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
