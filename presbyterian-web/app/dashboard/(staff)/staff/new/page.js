import { notFound } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import PersonForm from "@/components/DashboardComponents/person-form";
import { canManageStaff } from "@/Utilities/staffAdmin.mjs";
import { requireStaff } from "../../../session";
import { allBranches, allMinisters } from "../../../staff-data";

export default async function AddPerson() {
  const staff = await requireStaff();
  if (!canManageStaff(staff)) notFound();
  const branches = staff.is_superuser ? (await allBranches()).filter((branch) => branch.is_active) : [];
  const ministers = staff.is_superuser ? await allMinisters(branches) : [];

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/staff", label: "Back to staff" }}
        title="Add someone"
        lede="They get a link to choose their own password, for you to send them by WhatsApp or SMS."
      />
      <FormPage>
        <PersonForm
          id={null}
          values={{ role: "content_editor" }}
          superuser={staff.is_superuser}
          branches={branches}
          ministers={ministers}
          branchName={staff.branch?.name}
        />
      </FormPage>
    </main>
  );
}
