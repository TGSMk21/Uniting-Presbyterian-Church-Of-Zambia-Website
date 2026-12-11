import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import WrittenEditor from "@/components/WorkspaceComponents/written-editor";
import { isRowId } from "@/Utilities/workspace.mjs";
import { requireStaff, staffRequest } from "../../../../session";

// Changing a document written in the hub: saving makes a new version (D8.8).
export default async function EditDocument({ params }) {
  const staff = await requireStaff();
  const { id } = await params;
  if (!staff.workspace_member || !isRowId(id)) notFound();
  const { status, data } = await staffRequest(`/workspace/documents/${id}/`);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error("The workspace API didn't answer");
  if (!data.is_mine || data.kind !== "written") redirect(`/dashboard/documents/${id}`);
  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: `/dashboard/documents/${id}`, label: `Back to ${data.title}` }}
        title="Change the words"
      />
      <FormPage>
        <WrittenEditor document={data} />
      </FormPage>
    </main>
  );
}
