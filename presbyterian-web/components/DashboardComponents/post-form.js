"use client";

import { useActionState, useState } from "react";
import { savePost } from "@/app/dashboard/social-actions";
import { FACEBOOK_MAX, LINK_MAX, TITLE_MAX, WHATSAPP_MAX } from "@/Utilities/socialPosts.mjs";
import { useUnsavedChanges } from "./unsaved-changes";

function Field({ label, help, error, optional = false, children }) {
  return (
    <label className="dash-field">
      <span>{label}{optional && <span className="dash-optional"> (optional)</span>}</span>
      {children}
      {help && <small>{help}</small>}
      {error && <span className="dash-field-error" role="alert">{error}</span>}
    </label>
  );
}

// A count under a box, so writers see when WhatsApp's words get long.
function Words({ label, name, rows, max, value, error, help }) {
  const [text, setText] = useState(value);
  return (
    <Field label={label} error={error} help={`${help} ${text.length} of ${max} characters.`} optional>
      <textarea name={name} rows={rows} maxLength={max} value={text} onChange={(event) => setText(event.target.value)}
        aria-invalid={error ? true : undefined} />
    </Field>
  );
}

// Writing or changing a post (docs/design/SOCIAL.md). `values` are the boxes' starting values.
export default function PostForm({ scope, id = null, values, sendsBack = false, cancelHref }) {
  const unsaved = useUnsavedChanges();
  const [state, action, pending] = useActionState(savePost.bind(null, scope, id), { error: null, fields: {}, values: null });
  const shown = state.values || values;
  const hasErrors = state.error || Object.keys(state.fields).length > 0;

  return (
    <form action={action} className="dash-editor" {...unsaved.handlers}>
      <fieldset className="dash-section">
        <legend>The post</legend>
        <Field label="Name" help="For the dashboard and the calendar. It isn't posted." error={state.fields.title}>
          <input type="text" name="title" key={shown.title} defaultValue={shown.title} maxLength={TITLE_MAX} required
            aria-invalid={state.fields.title ? true : undefined} />
        </Field>
        <Words label="Words for Facebook" name="facebook_text" rows={8} max={FACEBOOK_MAX} value={shown.facebook_text}
          error={state.fields.facebook_text} help="The fuller version." />
        <Words label="Words for WhatsApp" name="whatsapp_text" rows={5} max={WHATSAPP_MAX} value={shown.whatsapp_text}
          error={state.fields.whatsapp_text} help="Keep it short. Put *stars* around words to show them in bold." />
        <Field label="Link" optional help="Where the post sends people, usually the item on the website." error={state.fields.link}>
          <input type="text" name="link" key={shown.link} defaultValue={shown.link} maxLength={LINK_MAX} inputMode="url" spellCheck={false}
            autoCapitalize="none" autoComplete="off" placeholder="https://" aria-invalid={state.fields.link ? true : undefined} />
        </Field>
      </fieldset>

      <fieldset className="dash-section">
        <legend>When it goes out</legend>
        <p className="dash-text">Zambia time. It shows on the calendar, so posts and events don&rsquo;t all land on one day.</p>
        <div className="so-when">
          <Field label="Day" optional error={state.fields.planned_for}>
            <input type="date" name="planned_date" key={shown.planned_date} defaultValue={shown.planned_date}
              aria-invalid={state.fields.planned_for ? true : undefined} />
          </Field>
          <Field label="Time" optional>
            <input type="time" name="planned_time" key={shown.planned_time} defaultValue={shown.planned_time} step={300} />
          </Field>
        </div>
      </fieldset>

      {sendsBack && (
        <p className="dash-notice dash-notice-warning">
          This post is approved. Changing its words, link or picture sends it back to the minister to approve again.
        </p>
      )}

      <div className="dash-savebar">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : id === null ? "Save the draft" : "Save changes"}
        </button>
        {cancelHref && <a href={cancelHref} className="dash-link">Cancel</a>}
        <p className="dash-savebar-status" role="status">
          {!pending && hasErrors && (
            <span className="dash-error">{state.error || "Nothing was saved. Please fix the boxes marked in red."}</span>
          )}
        </p>
      </div>
      {unsaved.dialog}
    </form>
  );
}
