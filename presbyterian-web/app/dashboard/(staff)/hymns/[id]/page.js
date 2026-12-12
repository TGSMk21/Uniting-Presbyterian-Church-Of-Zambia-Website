import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { isRowId } from "@/Utilities/branchContent.mjs";
import { collectionLabel, hymnOneLine, versesToText } from "@/Utilities/hymnText.mjs";
import { requireStaff, staffRequest } from "../../../session";
import HymnForm from "../hymn-form";

export const metadata = { title: "Edit hymn · Dashboard" };

export default async function EditHymnPage({ params }) {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const { id } = await params;
  if (!isRowId(id)) notFound();

  const { status, data } = await staffRequest(`/staff-hymns/${id}/`);
  if (status === 401) redirect("/dashboard/login");
  if (status === 404 || status === 403) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/hymns", label: "Back to hymns" }}
        context={collectionLabel(data.collection)}
        title={hymnOneLine(data)}
      />
      <FormPage>
        <HymnForm
          id={String(data.id)}
          initial={{
            collection: data.collection,
            number: data.number,
            title: data.title,
            verses: versesToText(data.verses),
            chorus: data.chorus ?? "",
            notes: data.notes ?? "",
          }}
        />
      </FormPage>
    </main>
  );
}
