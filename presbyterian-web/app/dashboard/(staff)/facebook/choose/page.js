import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import FacebookChooseForm from "@/components/DashboardComponents/facebook-choose-form";
import { CHOICE_COOKIE, isChoiceKey, isPageId, problemOf, socialPath } from "@/Utilities/facebookConnect.mjs";
import { isPostScope } from "@/Utilities/socialPosts.mjs";
import { requireStaff, staffRequest } from "../../../session";

export const metadata = { title: "Choose the Facebook page" };
export const dynamic = "force-dynamic";

// After signing in with Facebook, a person who looks after several pages chooses the branch's
// one (docs/design/SOCIAL.md, T34). The key for this step is in an httpOnly cookie.
export default async function ChooseFacebookPage() {
  await requireStaff();
  const key = (await cookies()).get(CHOICE_COOKIE)?.value;
  const { status, data } = isChoiceKey(key)
    ? await staffRequest("/staff-facebook/choices/", { method: "POST", body: { key } })
    : { status: 400, data: { code: "expired" } };
  if (status === 401) redirect("/dashboard/login");
  const scope = isPostScope(data?.scope) ? data.scope : null;
  const pages = status === 200 && Array.isArray(data?.pages)
    ? data.pages.filter((page) => isPageId(String(page?.id ?? ""))).map((page) => ({ id: String(page.id), name: String(page.name || page.id) }))
    : [];

  return (
    <main className="dash-main">
      <Link href={scope ? socialPath(scope) : "/dashboard/social"} className="dash-link" prefetch={false}>← Social posts</Link>
      <h1 className="dash-heading dash-heading-spaced">Choose the Facebook page</h1>
      {pages.length ? (
        <>
          <p className="dash-text">
            Your Facebook account looks after more than one page. Choose the one for{" "}
            <strong>{data.scope_name}</strong>. Approved posts will go to it by themselves.
          </p>
          <FacebookChooseForm pages={pages} />
        </>
      ) : (
        <p className="dash-notice dash-notice-ai" role="alert">{problemOf(status, data)}</p>
      )}
    </main>
  );
}
