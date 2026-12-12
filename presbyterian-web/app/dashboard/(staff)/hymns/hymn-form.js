"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { useConfirm } from "@/components/DashboardComponents/confirm-dialog";
import { useUnsavedChanges } from "@/components/DashboardComponents/unsaved-changes";
import { HYMN_COLLECTIONS } from "@/Utilities/hymnText.mjs";
import { deleteHymn, saveHymn } from "./hymns-actions";

// Add or edit one hymn inside FormPage with the sticky save bar (T16, U-29).
// Delete is available only on the edit page and uses confirm-dialog.js.
export default function HymnForm({ id = null, initial }) {
  const isNew = id === null;
  const [state, action, pending] = useActionState(saveHymn.bind(null, id), { error: null });
  const [collection, setCollection] = useState(initial.collection || "tumbuka");
  const [number, setNumber] = useState(initial.number ? String(initial.number) : "");
  const [title, setTitle] = useState(initial.title ?? "");
  const [verses, setVerses] = useState(initial.verses ?? "");
  const [chorus, setChorus] = useState(initial.chorus ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [deleteError, setDeleteError] = useState(null);
  const [deleting, startDelete] = useTransition();
  const [confirm, confirmDialog] = useConfirm();
  const unsaved = useUnsavedChanges();

  const busy = pending || deleting;

  async function onDelete() {
    const yes = await confirm({
      title: `Delete hymn ${initial.number}, ${initial.title}?`,
      message: "Members' phones lose it at their next update.",
      confirmLabel: "Delete hymn",
      danger: true,
    });
    if (!yes) return;
    setDeleteError(null);
    unsaved.clearDirty();
    startDelete(async () => {
      const result = await deleteHymn(id);
      if (result?.error) setDeleteError(result.error);
    });
  }

  return (
    <>
      <form action={action} className="dash-editor" {...unsaved.handlers}>
        <fieldset className="dash-section">
          <legend>Hymn details</legend>
          <label className="dash-field">
            <span>Collection</span>
            <select
              name="collection"
              value={collection}
              onChange={(event) => setCollection(event.target.value)}
              disabled={busy}
            >
              {HYMN_COLLECTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="dash-field">
            <span>Number</span>
            <input
              name="number"
              type="number"
              min={1}
              required
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className="dash-field">
            <span>Title</span>
            <input
              name="title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={busy}
            />
          </label>
        </fieldset>

        <fieldset className="dash-section">
          <legend>Words</legend>
          <label className="dash-field">
            <span>Verses</span>
            <textarea
              name="verses"
              rows={10}
              required
              value={verses}
              onChange={(event) => setVerses(event.target.value)}
              disabled={busy}
            />
            <small>Leave a blank line between verses. Line breaks inside a verse are kept.</small>
          </label>
          <label className="dash-field">
            <span>Chorus <span className="dash-optional">(optional)</span></span>
            <textarea
              name="chorus"
              rows={4}
              value={chorus}
              onChange={(event) => setChorus(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className="dash-field">
            <span>Notes <span className="dash-optional">(optional)</span></span>
            <input
              name="notes"
              type="text"
              maxLength={300}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={busy}
            />
            <small>For example the year, tune or author.</small>
          </label>
        </fieldset>

        {!isNew && (
          <div className="dash-danger-zone">
            <button type="button" className="dash-danger-button" onClick={onDelete} disabled={busy}>
              {deleting ? "Deleting…" : "Delete hymn"}
            </button>
            {deleteError && <p className="dash-error" role="alert">{deleteError}</p>}
          </div>
        )}

        <div className="dash-savebar">
          <button type="submit" className="btn-primary" disabled={busy}>
            {pending ? "Saving…" : isNew ? "Add hymn" : "Save changes"}
          </button>
          <Link href="/dashboard/hymns" className="dash-link" prefetch={false}>Cancel</Link>
          <p className="dash-savebar-status" role="status">
            {!busy && state?.error && <span className="dash-error">{state.error}</span>}
          </p>
        </div>
      </form>
      {confirmDialog}
      {unsaved.dialog}
    </>
  );
}
