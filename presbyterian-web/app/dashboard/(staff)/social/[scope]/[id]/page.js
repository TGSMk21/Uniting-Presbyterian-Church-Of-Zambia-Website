import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PostForm from "@/components/DashboardComponents/post-form";
import { CopyButton, PostPicture, PostSteps } from "@/components/DashboardComponents/post-parts";
import { getBranch } from "@/Services/api";
import { facebookLine } from "@/Utilities/facebookConnect.mjs";
import { NATIONAL, isPostId, isPostScope, plannedInputs, scopeName, stageLabel, wentOutOn, whenText } from "@/Utilities/socialPosts.mjs";
import { requireStaff, staffRequest } from "../../../../session";

const SAVED = { added: "Saved as a draft.", changed: "Saved." };

function Words({ platform, text, link }) {
  const withLink = link && !text.includes(link) ? `${text}\n\n${link}` : text;
  return (
    <section className="so-words" aria-labelledby={`${platform}-heading`}>
      <div className="so-words-head">
        <h2 id={`${platform}-heading`} className="dash-subheading">{platform}</h2>
        <CopyButton text={withLink} label={`Copy the words for ${platform}`} />
      </div>
      {text ? <p className="so-words-text dash-prewrap">{withLink}</p> : <p className="dash-help">No words for {platform}.</p>}
    </section>
  );
}

// One post: where it stands, what to do next, the words to copy and the picture to save.
export default async function PostPage({ params, searchParams }) {
  await requireStaff();
  const { scope, id } = await params;
  if (!isPostScope(scope) || !isPostId(id)) notFound();
  const query = await searchParams;

  const [{ status, data: post }, branch] = await Promise.all([
    staffRequest(`/staff/${encodeURIComponent(scope)}/posts/${id}/`),
    scope === NATIONAL ? null : getBranch(scope),
  ]);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  const base = `/dashboard/social/${scope}`;
  const stage = stageLabel(post.stage);
  const saved = Object.hasOwn(SAVED, query.saved ?? "") ? SAVED[query.saved] : null;
  const posted = post.stage === "posted";
  const planned = plannedInputs(post.planned_for);
  const facebook = facebookLine(post);

  return (
    <main className="dash-main">
      <Link href={base} className="dash-link" prefetch={false}>← Social posts</Link>
      <h1 className="dash-heading dash-heading-spaced">{post.title}</h1>
      <p className="dash-text">
        <strong>{scopeName(scope, branch?.name)}.</strong> {post.source}
        {post.written_by_name && `, by ${post.written_by_name}`}.
      </p>
      {saved && <p className="dash-notice" role="status">{saved}</p>}

      <div className="dash-review-bar so-bar">
        <span className={`dash-badge dash-badge-${stage.tone}`}>{stage.text}</span>
        <span className="dash-review-when">
          {posted
            ? `Posted on ${wentOutOn(post)}`
            : post.planned_for
              ? `${post.stage === "missed" ? "Was planned for" : "Goes out"} ${whenText(post.planned_for)}`
              : "No day or time yet"}
          {post.approved_by_name && ` · Approved by ${post.approved_by_name}`}
        </span>
      </div>
      {post.stage === "sent_back" && (
        <div className="dash-notice dash-notice-warning" role="note">
          <strong>The minister sent it back:</strong> <span className="dash-prewrap">{post.review_note}</span>
        </div>
      )}
      {facebook && (
        <p className={facebook.tone === "warning" ? "dash-notice dash-notice-warning" : "dash-help"} role={facebook.tone === "warning" ? "note" : undefined}>
          {facebook.text}
          {facebook.url && (
            <>
              {" "}<a href={facebook.url} className="dash-link" target="_blank" rel="noopener noreferrer">See it on Facebook</a>
            </>
          )}
        </p>
      )}
      {post.stage === "missed" && (
        <p className="dash-notice dash-notice-warning">The planned day has passed. Post it now and mark it, or give it a new time.</p>
      )}

      <PostSteps scope={scope} post={post} />

      <div className="so-grid">
        <Words platform="Facebook" text={post.facebook_text} link={post.link} />
        <Words platform="WhatsApp" text={post.whatsapp_text} link={post.link} />
        <PostPicture scope={scope} post={post} editable={!posted} />
      </div>

      {posted ? (
        <p className="dash-help so-gone">It has gone out, so it can&rsquo;t be changed. Write a new post if something needs correcting.</p>
      ) : (
        <>
          <h2 className="dash-subheading so-edit-heading">Change the post</h2>
          <PostForm
            scope={scope}
            id={String(post.id)}
            sendsBack={post.status === "approved" && !post.may_approve}
            values={{
              title: post.title, facebook_text: post.facebook_text, whatsapp_text: post.whatsapp_text, link: post.link,
              planned_date: planned.date, planned_time: planned.time,
            }}
          />
        </>
      )}
    </main>
  );
}
