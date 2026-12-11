import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import BranchAdminForm from "@/components/DashboardComponents/branch-admin-form";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { isBranchSlug } from "@/Utilities/branchContent.mjs";
import { requireStaff, staffRequest } from "../../../session";

const SAVED = { added: "Branch added. Next, add its first branch admin from Staff.", changed: "Saved." };

export default async function Branch({ params, searchParams }) {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const { slug } = await params;
  if (!isBranchSlug(slug)) notFound();
  const query = await searchParams;
  const saved = Object.hasOwn(SAVED, query.saved ?? "") ? SAVED[query.saved] : null;

  const [{ status, data: branch }, presbyteryList] = await Promise.all([
    staffRequest(`/staff-branches/${encodeURIComponent(slug)}/`),
    staffRequest("/staff-presbyteries/"),
  ]);
  const presbyteries = presbyteryList.status === 200 ? presbyteryList.data.results ?? presbyteryList.data : [];
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/branches", label: "Back to branches" }}
        title={branch.name}
        actions={
          <>
            <a href={`/${branch.slug}`} target="_blank" rel="noopener" className="btn-ghost">See it at /{branch.slug}</a>
            <Link href={`/dashboard/staff?branch=${branch.slug}`} className="btn-ghost" prefetch={false}>Its staff</Link>
            <Link href="/dashboard/content" className="btn-ghost" prefetch={false}>Its content</Link>
          </>
        }
      />
      {saved && <p className="dash-notice" role="status">{saved}</p>}
      <FormPage>
        <BranchAdminForm
          slug={branch.slug}
          values={{
            name: branch.name,
            contact_email: branch.contact_email,
            youtube_channel_id: branch.youtube_channel_id,
            is_active: branch.is_active,
            presbytery: branch.presbytery ?? "",
          }}
          presbyteries={presbyteries}
        />
      </FormPage>
    </main>
  );
}
