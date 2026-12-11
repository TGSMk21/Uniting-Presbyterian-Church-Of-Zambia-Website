import { notFound } from "next/navigation";
import BranchAdminForm from "@/components/DashboardComponents/branch-admin-form";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { requireStaff, staffRequest } from "../../../session";

export default async function AddBranch() {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const { status, data } = await staffRequest("/staff-presbyteries/");
  const presbyteries = status === 200 ? data.results ?? data : [];

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/branches", label: "Back to branches" }}
        title="Add a branch"
        lede="It appears on the website and in Find a branch straight away. Then add its first branch admin from Staff, and they fill in the rest."
      />
      <FormPage>
        <BranchAdminForm slug={null} values={{}} presbyteries={presbyteries} />
      </FormPage>
    </main>
  );
}
