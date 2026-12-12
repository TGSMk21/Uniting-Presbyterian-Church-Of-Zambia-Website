import { notFound, redirect } from "next/navigation";
import BranchDetailsForm from "@/components/DashboardComponents/branch-details-form";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { isBranchSlug } from "@/Utilities/branchContent.mjs";
import { formatPosition } from "@/Utilities/branchDetails.mjs";
import { requireStaff, staffRequest } from "../../../../session";

export default async function BranchDetails({ params }) {
  await requireStaff();
  const { branch } = await params;
  if (!isBranchSlug(branch)) notFound();

  // The API decides who can manage which branch; this page only asks it.
  const { status, data } = await staffRequest(`/staff/${encodeURIComponent(branch)}/details/`);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: `/dashboard/content/${branch}`, label: `Back to ${data.name || branch}` }}
        context={data.name}
        title="Contact details and map position"
        lede="These show on your About page, at the foot of every page, and in Find a branch."
      />
      <FormPage>
        <BranchDetailsForm
          branch={branch}
          values={{
            contact_email: data.contact_email || "",
            contact_phone: data.contact_phone || "",
            address: data.address || "",
            location_confirmed: Boolean(data.location_confirmed),
          }}
          positionText={formatPosition(data.latitude, data.longitude)}
          viewHref="/find-a-branch"
        />
      </FormPage>
    </main>
  );
}
