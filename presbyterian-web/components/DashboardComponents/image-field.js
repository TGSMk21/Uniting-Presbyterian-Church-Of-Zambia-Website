"use client";

import { useId, useRef, useState } from "react";
import { IMAGE_TYPES, shrinkImage } from "@/Utilities/imageUpload.mjs";
import { formatFileChoice } from "@/Utilities/uploadProgress.mjs";
import { useUploadStage } from "./use-upload-stage";

const TRY_AGAIN = "The photo couldn't be saved right now. Please try again in a moment.";

// `upload(formData)` and `remove()` save the change: page images and minister photos
// each pass their own.
export default function ImageField({ field, value, viewHref, upload, remove }) {
  const [custom, setCustom] = useState(value || "");
  const [chosen, setChosen] = useState(null);
  const [picked, setPicked] = useState("");
  const [removing, setRemoving] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const stage = useUploadStage();
  const fileInput = useRef(null);
  const inputId = useId();
  const busy = removing || stage.busy;

  function dropChosen() {
    if (chosen) URL.revokeObjectURL(chosen.preview);
    setChosen(null);
    setPicked("");
    if (fileInput.current) fileInput.current.value = "";
  }

  async function choose(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPicked(formatFileChoice(file));
    setOutcome(null);
    if (chosen) URL.revokeObjectURL(chosen.preview);
    setChosen(null);
    stage.beginResizing();
    try {
      const blob = await shrinkImage(file, field);
      setChosen({ blob, preview: URL.createObjectURL(blob) });
    } catch (error) {
      setPicked("");
      if (fileInput.current) fileInput.current.value = "";
      setOutcome({ error: error.message });
    } finally {
      stage.finish();
    }
  }

  async function saveChosen() {
    const form = new FormData();
    form.append("image", chosen.blob, "photo");
    setOutcome(null);
    stage.beginSending(chosen.blob.size);
    try {
      const result = await upload(form);
      if (result.signedOut) {
        window.location.assign("/dashboard/login");
        return;
      }
      if (result.error) {
        setOutcome({ error: result.error });
      } else {
        setCustom(result.url);
        dropChosen();
        setOutcome({ saved: true });
      }
    } catch {
      // Such as the connection dropping part way through.
      setOutcome({ error: TRY_AGAIN });
    } finally {
      stage.finish();
    }
  }

  async function removeCustom() {
    setRemoving(true);
    setOutcome(null);
    try {
      const result = await remove();
      if (result.signedOut) {
        window.location.assign("/dashboard/login");
        return;
      }
      if (result.error) {
        setOutcome({ error: result.error });
      } else {
        setCustom("");
        setOutcome({ saved: true });
      }
    } catch {
      setOutcome({ error: TRY_AGAIN });
    } finally {
      setRemoving(false);
    }
  }

  const shown = chosen?.preview || custom || field.default;
  const removeLabel = field.default ? "Go back to the original" : "Remove this photo";

  return (
    <div className="dash-image">
      <label className="dash-field" htmlFor={inputId}>{field.label}</label>
      <div className="dash-image-row">
        <div className="dash-image-frame">
          {shown ? (
            <img src={shown} alt={chosen ? `New ${field.label}, not saved yet` : `Current ${field.label}`} />
          ) : (
            <span>No photo yet</span>
          )}
        </div>
        <div className="dash-image-controls">
          <input
            id={inputId}
            ref={fileInput}
            type="file"
            accept={IMAGE_TYPES}
            disabled={busy}
            onChange={choose}
            className="dash-image-input"
          />
          {picked && <span className="dash-file-picked">{picked}</span>}
          <small>JPG, PNG or WebP. Large photos are made smaller for you.</small>
          <div className="dash-image-actions">
            {chosen ? (
              <>
                <button type="button" className="btn-primary" disabled={busy} onClick={saveChosen}>
                  {busy ? "Saving…" : "Use this photo"}
                </button>
                <button type="button" className="dash-quiet-button" disabled={busy} onClick={dropChosen}>
                  Cancel
                </button>
              </>
            ) : (
              custom && (
                <button type="button" className="dash-quiet-button" disabled={busy} onClick={removeCustom}>
                  {busy ? "Saving…" : removeLabel}
                </button>
              )
            )}
          </div>
          <p className="dash-image-status" role="status">
            {stage.busy && stage.message}
            {!busy && outcome?.saved && (
              <>
                Saved. <a href={viewHref} target="_blank" rel="noopener">View the page</a>
              </>
            )}
            {!busy && outcome?.error && <span className="dash-error">{outcome.error}</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
