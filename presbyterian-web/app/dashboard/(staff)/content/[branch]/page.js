import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import AutoSubmit from "@/components/DashboardComponents/auto-submit";
import PageHeader from "@/components/DashboardComponents/page-header";
import StatusChip from "@/components/DashboardComponents/status-chip";
import { getBranch, getBranches } from "@/Services/api";
import { isBranchSlug, manageableBranches } from "@/Utilities/branchContent.mjs";
import { branchHubSections } from "@/Utilities/branchHub.mjs";
import { requireStaff, staffRequest } from "../../../session";

// The single hub for everything about one branch's website and daily messages (T16, U-34).
export default async function BranchHub({ params }) {
  const staff = await requireStaff();
  const { branch } = await params;
  if (!isBranchSlug(branch)) notFound();

  const [overviewResult, branchData, allBranchesData] = await Promise.all([
    staffRequest("/staff-overview/"),
    getBranch(branch),
    staff.is_superuser ? getBranches() : Promise.resolve(null),
  ]);
  const { status, data: overviewData } = overviewResult;
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();

  const overviewBranches = status === 200 ? (overviewData?.branches || []) : [];
  const allBranches = staff.is_superuser
    ? (allBranchesData?.results?.length ? allBranchesData.results : overviewBranches)
    : [];
  const manageable = manageableBranches(staff, allBranches);
  const current = manageable.find((b) => b.slug === branch);
  if (!current) notFound();

  const branchName = branchData?.name || current.name || branch;
  const overview = overviewBranches.find((b) => b.slug === branch) || null;
  const sections = branchHubSections(branch, overview);
  const showSwitcher = manageable.length > 1;

  return (
    <main className="dash-main">
      <PageHeader
        back={showSwitcher ? { href: "/dashboard/content", label: "Back to branch websites" } : null}
        title={branchName}
        lede={`Everything on ${branchName}'s website, and its daily messages.`}
      />

      {showSwitcher && (
        <AutoSubmit action="/dashboard/content" className="dash-sort" submitLabel="Open branch">
          <label>
            <span>Branch</span>
            <select name="branch" defaultValue={branch}>
              {manageable.map(({ slug, name }) => (
                <option key={slug} value={slug}>{name}</option>
              ))}
            </select>
          </label>
        </AutoSubmit>
      )}

      {sections.map((section) => (
        <section key={section.title} className="dash-hub-section" aria-labelledby={`hub-${section.title.toLowerCase().replace(/\s+/g, "-")}`}>
          <h2 id={`hub-${section.title.toLowerCase().replace(/\s+/g, "-")}`} className="dash-hub-title">
            {section.title}
          </h2>
          <ul className="dash-rows dash-hub-rows">
            {section.rows.map((row) => (
              <li key={row.key}>
                <Link href={row.href} prefetch={false} className="dash-hub-row">
                  <span className="dash-hub-row-main">
                    <span className="dash-row-title">{row.label}</span>
                    <span className="dash-row-meta">{row.summary}</span>
                  </span>
                  <span className="dash-hub-row-end">
                    {row.chips.map((chip) => (
                      <StatusChip key={chip.text} tone={chip.tone}>{chip.text}</StatusChip>
                    ))}
                    <ChevronRight size={16} aria-hidden="true" className="dash-chevron" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
