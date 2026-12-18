"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changePostPicture, deletePost, postStep, removePostPicture } from "@/app/dashboard/social-actions";
import { marksFacebookByHand } from "@/Utilities/facebookConnect.mjs";
import { NOTE_MAX } from "@/Utilities/socialPosts.mjs";
import { useConfirm } from "./confirm-dialog";

// Copies a post's words, ready to paste into Facebook or WhatsApp.
export function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" className="btn-ghost dash-copy" onClick={copy} disabled={!text}>
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

const PICTURE_FROM = {
  upload: "A picture added here.",
  item: "The item's own picture.",
  banner: "The branch's banner, as the item has no picture of its own.",
};

// The picture: see it, save it to post by hand, or use another one.
export function PostPicture({ scope, post, editable }) {
  const router = useRouter();
  const input = useRef(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState(null);

  function run(task) {
    setError(null);
    start(async () => {
      const result = await task();
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  function choose(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("image", file);
    event.target.value = "";
    run(() => changePostPicture(scope, post.id, form));
  }

  return (
    <section className="so-picture" aria-labelledby="picture-heading">
      <h2 id="picture-heading" className="dash-subheading">Picture</h2>
      {post.picture ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- from the API's storage or YouTube */}
          <img src={post.picture} alt="" className="so-picture-img" />
          <p className="dash-help">{PICTURE_FROM[post.picture_from]}</p>
        </>
      ) : (
        <p className="dash-text">No picture. Add one, or the post goes out with words only.</p>
      )}
      <div className="dash-links">
        {post.picture && (
          <a href={`/dashboard/social/${scope}/${post.id}/picture`} className="btn-ghost" download>Download the picture</a>
        )}
        {editable && (
          <>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="dash-hidden" onChange={choose}
              aria-label="Choose another picture" />
            <button type="button" className="btn-ghost" disabled={pending} onClick={() => input.current?.click()}>
              {pending ? "Saving…" : post.picture ? "Use another picture" : "Add a picture"}
            </button>
            {post.picture_from === "upload" && (
              <button type="button" className="dash-quiet-button" disabled={pending}
                onClick={() => run(() => removePostPicture(scope, post.id))}>
                Go back to the item&rsquo;s own picture
              </button>
            )}
          </>
        )}
      </div>
      {error && <p className="dash-error" role="alert">{error}</p>}
    </section>
  );
}

// What to do next with the post: send it to the minister, approve or send back, mark where it
// went, or delete it.
export function PostSteps({ scope, post }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(null);
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState("");
  const [confirm, dialog] = useConfirm();
  const posted = post.stage === "posted";

  function step(action, body) {
    setError(null);
    start(async () => {
      const result = await postStep(scope, post.id, action, body);
      if (result.error || Object.keys(result.fields || {}).length) {
        setError(result.error || Object.values(result.fields).join(" "));
        return;
      }
      setNoting(false);
      setNote("");
      router.refresh();
    });
  }

  async function remove() {
    const sure = await confirm({
      title: "Delete this post?", message: "It is gone for good. The notice, event or sermon it came from stays.",
      confirmLabel: "Delete", danger: true,
    });
    if (!sure) return;
    setError(null);
    start(async () => {
      const result = await deletePost(scope, post.id);
      if (result?.error) setError(result.error);
    });
  }

  async function mark(platform, label) {
    const done = !post[`posted_${platform}_at`];
    if (!done) {
      const sure = await confirm({
        title: `Mark as not posted on ${label}?`,
        message: "Only do this if it was marked by mistake.",
        confirmLabel: "Mark as not posted",
      });
      if (!sure) return;
    }
    step("posted", { platform, done });
  }

  return (
    <section className="so-steps" aria-label="What to do next">
      {post.status === "draft" && (
        <div className="dash-links">
          <button type="button" className="btn-primary" disabled={pending} onClick={() => step("submit")}>
            {pending ? "Saving…" : post.may_approve ? "Approve" : "Send to the minister"}
          </button>
          <p className="dash-help">
            {post.may_approve
              ? "As the minister, your own posts need no second approval."
              : "The minister approves it, or sends it back with a note."}
          </p>
        </div>
      )}

      {post.status === "waiting" && (post.may_approve ? (
        <div className="dash-links">
          <button type="button" className="btn-primary" disabled={pending} onClick={() => step("approve")}>
            {pending ? "Saving…" : "Approve"}
          </button>
          <button type="button" className="btn-ghost" disabled={pending} aria-expanded={noting} onClick={() => setNoting((v) => !v)}>
            Send back
          </button>
        </div>
      ) : (
        <p className="dash-text">Waiting for the minister to approve it.</p>
      ))}

      {noting && (
        <form className="so-note" onSubmit={(event) => { event.preventDefault(); step("send-back", { note }); }}>
          <label className="dash-field">
            <span>What should change?</span>
            <textarea rows={3} value={note} maxLength={NOTE_MAX} onChange={(event) => setNote(event.target.value)} required />
          </label>
          <div className="dash-links">
            <button type="submit" className="btn-primary" disabled={pending || !note.trim()}>Send back with this note</button>
            <button type="button" className="dash-quiet-button" onClick={() => setNoting(false)}>Cancel</button>
          </div>
        </form>
      )}

      {post.status === "approved" && (
        <div className="so-marks">
          <p className="dash-text">
            {!marksFacebookByHand(post)
              ? post.posted_whatsapp_at ? "Posted on WhatsApp too." : "Mark WhatsApp once you have shared it there."
              : posted ? "Posted. Mark the other one when it goes out too." : "Once you have posted it, mark where it went."}
          </p>
          <div className="dash-links">
            {[["whatsapp", "WhatsApp"], ["facebook", "Facebook"]]
              // While Facebook posts it by itself (T34), nobody marks Facebook by hand.
              .filter(([platform]) => platform !== "facebook" || marksFacebookByHand(post))
              .map(([platform, label]) => {
              const at = post[`posted_${platform}_at`];
              return (
                <button key={platform} type="button" className={at ? "btn-primary" : "btn-ghost"} aria-pressed={Boolean(at)}
                  disabled={pending} onClick={() => mark(platform, label)}>
                  {at ? `Posted on ${label}` : `Mark as posted on ${label}`}
                </button>
              );
            })}
          </div>
          {post.planned_for === null && !posted && (
            <p className="dash-help">Give it a day and time below so it shows on the calendar.</p>
          )}
        </div>
      )}

      {!posted && (
        <button type="button" className="dash-link-button dash-link-danger dash-align-start" disabled={pending} onClick={remove}>
          Delete this post
        </button>
      )}
      {error && <p className="dash-error" role="alert">{error}</p>}
      {dialog}
    </section>
  );
}
