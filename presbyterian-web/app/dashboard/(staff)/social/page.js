import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBranches } from "@/Services/api";
import { facebookProblem } from "@/Utilities/facebookConnect.mjs";
import { postsHref } from "@/Utilities/socialPosts.mjs";
import { requireStaff } from "../../session";

// Posts for Facebook and WhatsApp (docs/design/SOCIAL.md). Everyone but a superuser goes
// straight to their own branch's posts; a superuser picks one.
export default async function SocialPosts({ searchParams }) {
  const staff = await requireStaff();
  const href = postsHref(staff);
  if (!href) notFound();
  // A Facebook sign-in problem with no branch to show it on (T34) goes along, by its code only.
  const code = (await searchParams)?.facebook_problem;
  const problem = facebookProblem(code);
  if (href !== "/dashboard/social") redirect(problem ? `${href}?facebook_problem=${code}#facebook` : href);

  const branches = (await getBranches())?.results || [];
  return (
    <main className="dash-main">
      <h1 className="dash-heading dash-heading-spaced">Social posts</h1>
      <p className="dash-text">Posts for Facebook and WhatsApp. Choose whose posts to look after.</p>
      {problem && <p className="dash-notice dash-notice-ai" role="alert">{problem}</p>}
      <section className="dash-panel">
        <ul className="dash-page-list">
          <li><Link href="/dashboard/social/national" prefetch={false}>The national church</Link></li>
          {branches.map((branch) => (
            <li key={branch.slug}><Link href={`/dashboard/social/${branch.slug}`} prefetch={false}>{branch.name}</Link></li>
          ))}
        </ul>
      </section>
    </main>
  );
}
