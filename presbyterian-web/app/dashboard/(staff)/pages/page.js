import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import EmptyState from "@/components/DashboardComponents/empty-state";
import PageHeader from "@/components/DashboardComponents/page-header";
import { manageableBranches } from "@/Utilities/branchContent.mjs";
import { pageSchema } from "@/Utilities/pageContent.mjs";
import { requireStaff } from "../../session";

// National site wording for superusers (T16, U-34). Branch staff are sent to their
// own branch's page-wording list inside the hub.
export default async function PagesList() {
  const staff = await requireStaff();

  if (!staff.is_superuser && staff.role !== "super_admin") {
    const manageable = manageableBranches(staff, []);
    if (manageable.length === 1) {
      redirect(`/dashboard/content/${manageable[0].slug}/pages`);
    }
    return (
      <main className="dash-main">
        <PageHeader title="National site" />
        <EmptyState title="No pages available">
          Your role doesn&apos;t include editing pages.
        </EmptyState>
      </main>
    );
  }

  const pages = Object.entries(pageSchema.national);

  return (
    <main className="dash-main">
      <PageHeader
        title="National site"
        lede="Choose a national page to change its headings, text and photos. Branch pages are inside each branch's hub."
      />
      <ul className="dash-rows dash-hub-rows">
        {pages.map(([page, { label }]) => (
          <li key={page}>
            <Link href={`/dashboard/pages/national/${page}`} prefetch={false} className="dash-hub-row">
              <span className="dash-row-title">{label}</span>
              <span className="dash-hub-row-end">
                <ChevronRight size={16} aria-hidden="true" className="dash-chevron" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
