"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StatusChip from "@/components/DashboardComponents/status-chip";
import { HYMN_COLLECTIONS, parseHymnBatch, previewHymnBatch } from "@/Utilities/hymnText.mjs";
import { importHymnsText } from "./hymns-actions";

const EXAMPLE = `1 Amazing grace
Amazing grace, how sweet the sound
That saved a wretch like me

Chorus: Praise the Lord

2 Next hymn title
First line of the next hymn`;

// Plain-text batch import for hymns with a check-and-preview step (T16, U-29).
export default function HymnImportForm({ existingHymns }) {
  const router = useRouter();
  const [collection, setCollection] = useState("english");
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [pending, start] = useTransition();

  function onCheck(event) {
    event.preventDefault();
    setOutcome(null);
    const parsed = parseHymnBatch(text, collection);
    const preview = parsed.errors.length === 0
      ? previewHymnBatch(parsed.hymns, existingHymns)
      : [];
    setChecked({ ...parsed, preview });
  }

  function onImport() {
    if (!checked || checked.hymns.length === 0) return;
    setOutcome(null);
    start(async () => {
      const result = await importHymnsText(collection, text);
      if (result.signedOut) {
        window.location.assign("/dashboard/login");
        return;
      }
      if (result.error) {
        setOutcome({ error: result.error });
        return;
      }
      setText("");
      setChecked(null);
      setOutcome({ ok: result.ok });
      router.refresh();
    });
  }

  const ready = Boolean(checked && checked.errors.length === 0 && checked.preview.length > 0);

  return (
    <div className="dash-editor">
      <form onSubmit={onCheck}>
        <fieldset className="dash-section">
          <legend>Paste hymns</legend>
          <label className="dash-field">
            <span>Collection</span>
            <select
              name="collection"
              value={collection}
              onChange={(event) => {
                setCollection(event.target.value);
                setChecked(null);
                setOutcome(null);
              }}
              disabled={pending}
            >
              {HYMN_COLLECTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="dash-field">
            <span>Hymns text</span>
            <textarea
              name="text"
              rows={14}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setChecked(null);
                setOutcome(null);
              }}
              placeholder={EXAMPLE}
              disabled={pending}
            />
            <small>
              Start each hymn with its number and title (for example 1 Amazing grace). Leave a blank line between
              verses. Start a chorus with Chorus: on its own block.
            </small>
          </label>
          <div className="dash-actions">
            <button type="submit" className={ready ? "btn-ghost" : "btn-primary"} disabled={pending || !text.trim()}>
              Check
            </button>
          </div>
        </fieldset>
      </form>

      {outcome?.ok && (
        <p className="dash-notice" role="status">
          {outcome.ok}.{" "}
          <Link href={`/dashboard/hymns?collection=${collection}`} className="dash-link" prefetch={false}>
            Back to hymns
          </Link>
        </p>
      )}
      {outcome?.error && <p className="dash-error" role="alert">{outcome.error}</p>}

      {checked && checked.errors.length > 0 && (
        <section className="dash-section" aria-label="Problems found">
          <h2 className="dash-subheading">Fix these lines before adding</h2>
          <ul className="dash-error-list" role="alert">
            {checked.errors.map((err, index) => (
              <li key={`${err.line}-${index}`}>{err.message}</li>
            ))}
          </ul>
        </section>
      )}

      {ready && (
        <section className="dash-section" aria-label="Preview">
          <h2 className="dash-subheading">Preview ({checked.preview.length})</h2>
          <table className="dash-table">
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Title</th>
                <th scope="col">Verses</th>
                <th scope="col">Chorus</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {checked.preview.map((row) => (
                <tr key={row.number}>
                  <td data-label="Number" className="dash-num">{row.number}</td>
                  <td data-label="Title">{row.title}</td>
                  <td data-label="Verses">{row.verseCount}</td>
                  <td data-label="Chorus">{row.hasChorus ? "Yes" : "No"}</td>
                  <td data-label="Status">
                    <StatusChip tone={row.status === "New" ? "info" : "warning"}>{row.status}</StatusChip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="dash-savebar">
            <button type="button" className="btn-primary" onClick={onImport} disabled={pending}>
              {pending ? "Adding…" : "Add these hymns"}
            </button>
            <Link href="/dashboard/hymns" className="dash-link" prefetch={false}>Cancel</Link>
          </div>
        </section>
      )}
    </div>
  );
}
