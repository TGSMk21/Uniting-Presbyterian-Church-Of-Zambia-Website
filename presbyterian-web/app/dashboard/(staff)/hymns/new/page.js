import { notFound } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import { HYMN_COLLECTIONS } from "@/Utilities/hymnText.mjs";
import { requireStaff } from "../../../session";
import HymnForm from "../hymn-form";

export const metadata = { title: "New hymn · Dashboard" };

const VALID_COLLECTIONS = new Set(HYMN_COLLECTIONS.map((c) => c.value));

export default async function NewHymnPage({ searchParams }) {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const query = await searchParams;
  const collection = VALID_COLLECTIONS.has(query?.collection ?? "") ? query.collection : "tumbuka";

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: "/dashboard/hymns", label: "Back to hymns" }}
        title="New hymn"
      />
      <FormPage>
        <HymnForm
          id={null}
          initial={{ collection, number: "", title: "", verses: "", chorus: "", notes: "" }}
        />
      </FormPage>
    </main>
  );
}
