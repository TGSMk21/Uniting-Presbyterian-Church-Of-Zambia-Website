"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { uploadMedia } from "@/app/dashboard/content-actions";
import { shrinkImage } from "@/Utilities/imageUpload.mjs";
import { ACCEPT, MEDIA_LIMITS, checkBeforeUpload, isPhoto, photoSpec } from "@/Utilities/mediaLibrary.mjs";
import { formatFileChoice } from "@/Utilities/uploadProgress.mjs";
import { useUploadStage } from "./use-upload-stage";

const TRY_AGAIN = "The file couldn't be added right now. Please try again in a moment.";

export function MediaLibraryHeader({ branch, branchName, showUploadButton }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader
        back={{ href: `/dashboard/content/${branch}`, label: `Back to ${branchName}` }}
        context={branchName}
        title="Media library"
        lede="Photos, documents and recordings for your branch's staff. They aren't shown on the website, and links to them stop working after an hour."
        actions={showUploadButton && !open ? (
          <button type="button" className="btn-primary" onClick={() => setOpen(true)}>Upload a file</button>
        ) : null}
      />
      {open && (
        <FormPage>
          <MediaUpload branch={branch} onCancel={() => setOpen(false)} />
        </FormPage>
      )}
    </>
  );
}

export default function MediaUpload({ branch, triggerLabel = null, onCancel = null }) {
  const router = useRouter();
  const form = useRef(null);
  const [open, setOpen] = useState(!triggerLabel);
  const [picked, setPicked] = useState("");
  const [outcome, setOutcome] = useState({ error: null, fields: {} });
  const upload = useUploadStage();
  const fileId = useId();

  if (!open) {
    return (
      <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
        {triggerLabel}
      </button>
    );
  }

  async function submit(event) {
    event.preventDefault();
    const typed = new FormData(form.current);
    const file = typed.get("file");
    // With nothing chosen, browsers still send an empty, nameless file.
    const chosen = file instanceof File && file.name ? file : undefined;
    const problem = checkBeforeUpload(chosen);
    if (problem) {
      setOutcome({ error: null, fields: { file: problem } });
      return;
    }
    setOutcome({ error: null, fields: {} });
    try {
      let bytes = chosen.size;
      // Phone photos are often larger than the website's host accepts, so they're made smaller here first.
      if (isPhoto(chosen)) {
        upload.beginResizing();
        const smaller = await shrinkImage(chosen, photoSpec(chosen));
        bytes = smaller.size;
        typed.set("file", smaller, chosen.name);
      }
      upload.beginSending(bytes);
      const result = await uploadMedia(branch, typed);
      if (result.signedOut) {
        window.location.assign("/dashboard/login");
        return;
      }
      if (result.id) {
        form.current.reset();
        setPicked("");
        if (onCancel) onCancel();
        else if (triggerLabel) setOpen(false);
        router.push(`/dashboard/content/${branch}/media?saved=added`);
        router.refresh();
        return;
      }
      setOutcome({ error: result.error, fields: result.fields || {} });
    } catch (error) {
      // shrinkImage explains itself; anything else is likely the connection.
      setOutcome({ error: null, fields: { file: error?.message && isPhoto(chosen) ? error.message : TRY_AGAIN } });
    } finally {
      upload.finish();
    }
  }

  const close = () => {
    if (onCancel) onCancel();
    else if (triggerLabel) setOpen(false);
  };

  const { fields } = outcome;
  const busy = upload.busy;
  return (
    <form ref={form} onSubmit={submit} className="dash-editor dash-media-upload" noValidate>
      <fieldset className="dash-section">
        <legend>Upload a file</legend>
        <label className="dash-field" htmlFor={fileId}>
          <span>File</span>
          <input
            id={fileId}
            type="file"
            name="file"
            accept={ACCEPT}
            required
            disabled={busy}
            aria-invalid={fields.file ? true : undefined}
            onChange={(event) => {
              setPicked(formatFileChoice(event.target.files));
              setOutcome({ error: null, fields: {} });
            }}
          />
          {picked && <span className="dash-file-picked">{picked}</span>}
          <small>
            Photos, PDFs, Word, Excel and PowerPoint files, and MP3 or M4A recordings, up to 4 MB. Photos are made
            smaller and have hidden details, such as where they were taken, removed. Only your branch&apos;s staff can see
            these files.
          </small>
          {fields.file && <span className="dash-field-error" role="alert">{fields.file}</span>}
        </label>
        <label className="dash-field">
          <span>Title<span className="dash-optional"> (optional)</span></span>
          <input type="text" name="title" maxLength={MEDIA_LIMITS.title} aria-invalid={fields.title ? true : undefined} />
          <small>Leave empty to use the file&apos;s name.</small>
          {fields.title && <span className="dash-field-error" role="alert">{fields.title}</span>}
        </label>
        <label className="dash-field">
          <span>Tags<span className="dash-optional"> (optional)</span></span>
          <input type="text" name="tags" autoComplete="off" aria-invalid={fields.tags ? true : undefined} />
          <small>Words to find it by, with commas between them, like Easter, Youth.</small>
          {fields.tags && <span className="dash-field-error" role="alert">{fields.tags}</span>}
        </label>
      </fieldset>
      <div className="dash-savebar">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Adding…" : "Add file"}</button>
        {(onCancel || triggerLabel) && (
          <button type="button" className="btn-ghost" onClick={close} disabled={busy}>Cancel</button>
        )}
        <p className="dash-savebar-status" role="status">
          {busy && upload.message}
          {!busy && outcome.error && <span className="dash-error">{outcome.error}</span>}
        </p>
      </div>
    </form>
  );
}
