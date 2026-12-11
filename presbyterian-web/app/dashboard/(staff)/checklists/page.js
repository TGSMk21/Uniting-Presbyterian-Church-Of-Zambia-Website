import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import ChecklistEditor from "@/components/WorkspaceComponents/checklist-editor";
import { requireStaff, staffRequest } from "../../session";

// The routine meetings' usual deliverables (Task 8.4). The superuser keeps them current;
// organisers pick one when planning a meeting.
export default async function Checklists() {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const [templates, structure] = await Promise.all([staffRequest("/workspace/templates/"),
    staffRequest("/workspace/structure/")]);
  if (templates.status === 401) redirect("/dashboard/login");
  if (templates.status !== 200 || structure.status !== 200) throw new Error("The workspace API didn't answer");

  return (
    <main className="dash-main">
      <PageHeader
        title="Checklists"
        lede="What is usually brought to each kind of meeting, and who prepares it. When a meeting is planned with a checklist, whoever holds each office is asked for their part."
      />
      <FormPage>
        <ChecklistEditor templates={templates.data} positions={structure.data.positions} />
      </FormPage>
    </main>
  );
}
