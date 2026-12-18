import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PostForm from "@/components/DashboardComponents/post-form";
import { getBranch } from "@/Services/api";
import { NATIONAL, isPostScope, scopeName } from "@/Utilities/socialPosts.mjs";
import { requireStaff, staffRequest } from "../../../../session";

// A post written from nothing (docs/design/SOCIAL.md).
export default async function NewPost({ params }) {
  await requireStaff();
  const { scope } = await params;
  if (!isPostScope(scope)) notFound();
  // Asks the API first, so someone who can't write here gets "not found", not a form.
  const [check, branch] = await Promise.all([
    staffRequest(`/staff/${encodeURIComponent(scope)}/posts/summary/`),
    scope === NATIONAL ? null : getBranch(scope),
  ]);
  if (check.status === 401) redirect("/dashboard/login");
  if (check.status === 403 || check.status === 404) notFound();
  if (check.status !== 200) throw new Error(`The staff API answered ${check.status}`);

  const base = `/dashboard/social/${scope}`;
  return (
    <main className="dash-main">
      <Link href={base} className="dash-link" prefetch={false}>← Social posts</Link>
      <h1 className="dash-heading dash-heading-spaced">Write a post</h1>
      <p className="dash-text">
        <strong>{scopeName(scope, branch?.name)}.</strong> It starts as a draft. When it&rsquo;s ready, send it to the
        minister.
      </p>
      <PostForm
        scope={scope}
        values={{ title: "", facebook_text: "", whatsapp_text: "", link: "", planned_date: "", planned_time: "" }}
        cancelHref={base}
      />
    </main>
  );
}
