import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { requireStaff, staffRequest } from "../../../session";
import HymnImportForm from "../hymn-import-form";

export const metadata = { title: "Add many hymns · Dashboard" };

export default async function ImportHymnsPage() {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();

  const { status, data } = await staffRequest("/staff-hymns/");
  if (status === 401) redirect("/dashboard/login");
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  const existing = (Array.isArray(data) ? data : []).map(({ collection, number, title }) => ({
    collection,
    number,
    title,
  }));

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/hymns", label: "Back to hymns" }}
        title="Add many hymns"
        lede="Paste hymns as plain text, check the preview, then add them to a collection."
      />
      <FormPage>
        <HymnImportForm existingHymns={existing} />
      </FormPage>
    </main>
  );
}
