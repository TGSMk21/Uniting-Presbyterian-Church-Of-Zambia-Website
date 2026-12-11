"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { useUnsavedChanges } from "@/components/DashboardComponents/unsaved-changes";
import { saveChecklist } from "@/app/dashboard/workspace-actions";
import { levelLabel } from "@/Utilities/workspace.mjs";

let nextKey = 0;
const line = (item = {}) => ({
  key: ++nextKey,
  title: item.title ?? "",
  who: item.for_minister ? "minister" : item.position ? String(item.position) : "",
  days_before: item.days_before ?? 7,
});

// Routine meeting checklists in one form with a single sticky save bar (Task 8.4, T15 U-36).
export default function ChecklistEditor({ templates, positions }) {
  const router = useRouter();
  const unsaved = useUnsavedChanges();
  const [entries, setEntries] = useState(() =>
    templates.map((t) => ({
      id: t.id,
      level: t.level,
      name: t.name,
      lines: t.items.map(line),
    })),
  );
  const [dirtyIds, setDirtyIds] = useState(() => new Set());
  const [message, setMessage] = useState(null);
  const [pending, start] = useTransition();

  const markChanged = (id) => {
    setMessage(null);
    unsaved.markDirty();
    setDirtyIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const setName = (id, value) => {
    markChanged(id);
    setEntries((all) => all.map((entry) => (entry.id === id ? { ...entry, name: value } : entry)));
  };

  const setLineField = (id, key, field, value) => {
    markChanged(id);
    setEntries((all) =>
      all.map((entry) => (entry.id !== id ? entry : {
        ...entry,
        lines: entry.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
      })),
    );
  };

  const addLine = (id) => {
    markChanged(id);
    setEntries((all) =>
      all.map((entry) => (entry.id !== id ? entry : { ...entry, lines: [...entry.lines, line()] })),
    );
  };

  const removeLine = (id, key) => {
    markChanged(id);
    setEntries((all) =>
      all.map((entry) => (entry.id !== id ? entry : {
        ...entry,
        lines: entry.lines.filter((l) => l.key !== key),
      })),
    );
  };

  const onSubmit = (event) => {
    event.preventDefault();
    const toSave = entries.filter((entry) => dirtyIds.has(entry.id));
    if (!toSave.length) return;
    start(async () => {
      const remaining = new Set(dirtyIds);
      for (const entry of toSave) {
        const result = await saveChecklist(entry.id, {
          name: entry.name,
          items: entry.lines.map((l) => ({
            title: l.title,
            who: l.who,
            position: l.who === "minister" ? null : l.who,
            days_before: l.days_before,
          })),
        });
        if (result.signedOut) return window.location.assign("/dashboard/login");
        if (!result.ok) {
          setDirtyIds(remaining);
          setMessage({ error: `${entry.name || "Checklist"}: ${result.error}` });
          return;
        }
        remaining.delete(entry.id);
      }
      setDirtyIds(new Set());
      unsaved.clearDirty();
      setMessage({ ok: "Checklists saved." });
      router.refresh();
    });
  };

  return (
    <form className="ws-checklists-form" onSubmit={onSubmit}>
      {message?.error && <p className="dash-error" role="alert">{message.error}</p>}
      {message?.ok && <p className="ws-saved" role="status">{message.ok}</p>}
      {entries.map((entry) => {
        const levelPositions = positions.filter((p) => p.level === entry.level);
        return (
          <section key={entry.id} className="ws-panel ws-checklist" aria-label={entry.name}>
            <p className="ws-level-label">{levelLabel(entry.level)} meetings</p>
            <div className="ws-checklist-editor">
              <label className="dash-field">
                <span>Name</span>
                <input type="text" value={entry.name} maxLength={100} required
                  onChange={(event) => setName(entry.id, event.target.value)} />
              </label>
              <ol className="ws-lines">
                {entry.lines.map((l, index) => (
                  <li key={l.key}>
                    <label className="dash-field ws-line-title">
                      <span className={index ? "sr-only" : undefined}>To bring</span>
                      <input type="text" value={l.title} maxLength={200} required placeholder="e.g. Financial report"
                        onChange={(event) => setLineField(entry.id, l.key, "title", event.target.value)} />
                    </label>
                    <label className="dash-field ws-line-who">
                      <span className={index ? "sr-only" : undefined}>Prepared by</span>
                      <select value={l.who} onChange={(event) => setLineField(entry.id, l.key, "who", event.target.value)}>
                        {entry.level === "branch" && <option value="minister">Minister</option>}
                        {levelPositions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        <option value="">Chosen each time</option>
                      </select>
                    </label>
                    <label className="dash-field ws-line-days">
                      <span className={index ? "sr-only" : undefined}>Days before</span>
                      <input type="number" min={0} max={90} value={l.days_before}
                        onChange={(event) => setLineField(entry.id, l.key, "days_before", event.target.value)} />
                    </label>
                    <button type="button" className="ws-icon-button" aria-label={`Remove ${l.title || "this line"}`}
                      onClick={() => removeLine(entry.id, l.key)}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ol>
              <div className="ws-actions">
                <button type="button" className="btn-ghost" onClick={() => addLine(entry.id)}>
                  <Plus size={16} aria-hidden="true" /> Add a line
                </button>
              </div>
            </div>
          </section>
        );
      })}
      {dirtyIds.size > 0 && (
        <div className="dash-savebar">
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Save checklists"}
          </button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
