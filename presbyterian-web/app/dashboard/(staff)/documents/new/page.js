import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import DocumentForm from "@/components/WorkspaceComponents/document-form";
import { isRowId } from "@/Utilities/workspace.mjs";
import { requireStaff, staffRequest } from "../../../session";

export default async function AddDocument({ searchParams }) {
  const staff = await requireStaff();
  if (!staff.workspace_member) notFound();
  const { meeting: meetingId } = await searchParams;
  let meeting = null;
  if (isRowId(meetingId)) {
    const { status, data } = await staffRequest(`/workspace/meetings/${meetingId}/`);
    if (status === 401) redirect("/dashboard/login");
    if (status === 200) meeting = { id: data.id, title: data.title };
  }
  return (
    <main className="dash-main">
      <PageHeader
        back={{
          href: meeting ? `/dashboard/meetings/${meeting.id}` : "/dashboard/documents",
          label: meeting ? `Back to ${meeting.title}` : "Back to documents",
        }}
        title={meeting ? "Share a document with this meeting" : "Add a document"}
      />
      <FormPage>
        <DocumentForm meeting={meeting} />
      </FormPage>
    </main>
  );
}
