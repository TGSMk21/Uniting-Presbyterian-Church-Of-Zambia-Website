import Link from "next/link";
import { notFound } from "next/navigation";
import EmptyState from "@/components/DashboardComponents/empty-state";
import PageHeader from "@/components/DashboardComponents/page-header";
import { requireStaff } from "../../session";
import { allBranches } from "../../staff-data";

export default async function Branches() {
  const staff = await requireStaff();
  if (!staff.is_superuser) notFound();
  const branches = await allBranches();

  return (
    <main className="dash-main">
      <PageHeader
        title="Branches"
        lede="Add a branch, rename it, set its YouTube channel, or take it off the website. Its own staff change everything else from their branch hub."
        actions={branches.length > 0 && (
          <Link href="/dashboard/branches/new" className="btn-primary" prefetch={false}>Add a branch</Link>
        )}
      />
      {branches.length === 0 ? (
        <EmptyState
          title="No branches yet"
          action={<Link href="/dashboard/branches/new" className="btn-primary" prefetch={false}>Add a branch</Link>}
        >
          Add a branch to show it on the website and let its staff manage its content.
        </EmptyState>
      ) : (
        <ul className="dash-rows">
          {branches.map((branch) => (
            <li key={branch.slug}>
              <Link href={`/dashboard/branches/${branch.slug}`} prefetch={false}>
                <span className="dash-row-title">{branch.name}</span>
                <span className="dash-row-meta">
                  /{branch.slug} · {branch.staff_count === 1 ? "1 staff account" : `${branch.staff_count} staff accounts`}
                  {!branch.youtube_channel_id && " · No YouTube channel"}
                  {!branch.is_active && <span className="dash-badge">Not on the website</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
