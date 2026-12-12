import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import PageHeader from "@/components/DashboardComponents/page-header";
import { getBranch, getBranches } from "@/Services/api";
import { isBranchSlug, manageableBranches } from "@/Utilities/branchContent.mjs";
import { pageSchema } from "@/Utilities/pageContent.mjs";
import { requireStaff } from "../../../../session";

// One branch's page-wording list, reached from the branch hub (T16, U-34).
export default async function BranchPages({ params }) {
  const staff = await requireStaff();
  const { branch } = await params;
  if (!isBranchSlug(branch)) notFound();

  const [branchData, allBranchesData] = await Promise.all([
    getBranch(branch),
    staff.is_superuser ? getBranches() : Promise.resolve(null),
  ]);
  const allBranches = staff.is_superuser ? (allBranchesData?.results || []) : [];
  const manageable = manageableBranches(staff, allBranches);
  const current = manageable.find((b) => b.slug === branch);
  if (!current) notFound();

  const branchName = branchData?.name || current.name || branch;
  const pages = Object.entries(pageSchema.branch);

  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: `/dashboard/content/${branch}`, label: `Back to ${branchName}` }}
        context={branchName}
        title="Page wording"
        lede="Choose a page to change its headings, text and photos."
      />
      <ul className="dash-rows dash-hub-rows">
        {pages.map(([page, { label }]) => (
          <li key={page}>
            <Link href={`/dashboard/pages/${branch}/${page}`} prefetch={false} className="dash-hub-row">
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
