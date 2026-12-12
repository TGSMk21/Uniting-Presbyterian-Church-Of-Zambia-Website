import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import EmptyState from "@/components/DashboardComponents/empty-state";
import PageHeader from "@/components/DashboardComponents/page-header";
import StatusChip from "@/components/DashboardComponents/status-chip";
import { isBranchSlug, manageableBranches } from "@/Utilities/branchContent.mjs";
import { branchThingsToCheck } from "@/Utilities/branchHub.mjs";
import { requireStaff, staffRequest } from "../../session";

// Branch websites index (T16, U-34):
// - one-branch staff go straight to their hub;
// - ?branch=<slug> (from the hub's branch switcher) redirects to that branch's hub;
// - superusers see one compact table of every branch.
export default async function BranchWebsites({ searchParams }) {
  const staff = await requireStaff();
  const query = await searchParams;

  if (staff.is_superuser && isBranchSlug(query?.branch)) {
    redirect(`/dashboard/content/${query.branch}`);
  }

  if (!staff.is_superuser) {
    const manageable = manageableBranches(staff, []);
    if (manageable.length === 1) {
      redirect(`/dashboard/content/${manageable[0].slug}`);
    }
    return (
      <main className="dash-main">
        <PageHeader title="Branch websites" />
        <EmptyState title="No branch websites available">
          Your role doesn&apos;t include managing branch websites.
        </EmptyState>
      </main>
    );
  }

  const { status, data } = await staffRequest("/staff-overview/");
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  const branches = status === 200 ? (data?.branches || []) : [];

  return (
    <main className="dash-main">
      <PageHeader
        title="Branch websites"
        lede="Choose a branch to update its website, daily messages and media library."
      />
      {status !== 200 ? (
        <EmptyState title="The branches couldn't be loaded right now">
          Please try again in a moment.
        </EmptyState>
      ) : branches.length === 0 ? (
        <EmptyState title="No branches yet" />
      ) : (
        <table className="dash-table">
          <thead>
            <tr>
              <th scope="col">Branch</th>
              <th scope="col">Tomorrow&apos;s message</th>
              <th scope="col">Things to check</th>
            </tr>
          </thead>
          <tbody>
            {branches.map((branch) => (
              <tr key={branch.slug}>
                <td data-label="Branch">
                  <Link href={`/dashboard/content/${branch.slug}`} prefetch={false} className="dash-table-link">
                    {branch.name}
                  </Link>
                </td>
                <td data-label="Tomorrow's message">
                  {branch.tomorrow_published ? (
                    <StatusChip tone="success">Published</StatusChip>
                  ) : (
                    <StatusChip tone="warning">Missing</StatusChip>
                  )}
                </td>
                <td data-label="Things to check" className={branch.drafts > 0 || branch.sermons_waiting > 0 ? undefined : "dash-muted"}>
                  {branchThingsToCheck(branch)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
