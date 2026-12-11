import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import MeetingForm from "@/components/WorkspaceComponents/meeting-form";
import { placeOptions } from "@/Utilities/meetings.mjs";
import { requireStaff, staffRequest } from "../../../session";

export default async function PlanMeeting({ searchParams }) {
  const staff = await requireStaff();
  if (!staff.workspace_member) notFound();
  const { date } = await searchParams;
  const [me, templates] = await Promise.all([staffRequest("/workspace/me/"), staffRequest("/workspace/templates/")]);
  if (me.status === 401) redirect("/dashboard/login");
  if (me.status !== 200) throw new Error("The workspace API didn't answer");
  const places = placeOptions(me.data.organise);
  if (!places.length) notFound();

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/meetings", label: "Back to meetings" }}
        title="Plan a meeting"
      />
      <FormPage>
        <MeetingForm places={places} templates={templates.status === 200 ? templates.data : []} defaultDate={/^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date : ""} />
      </FormPage>
    </main>
  );
}
