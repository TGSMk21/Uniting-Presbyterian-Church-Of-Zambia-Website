import { notFound, redirect } from "next/navigation";
import PageHeader from "@/components/DashboardComponents/page-header";
import AddPresbytery from "@/components/WorkspaceComponents/add-presbytery";
import OfficeList, { StructureTable, UnplacedBranches } from "@/components/WorkspaceComponents/office-list";
import { structureRows } from "@/Utilities/workspace.mjs";
import { requireStaff, staffRequest } from "../../session";

// The church's structure as one full-width table (Task 8.1; T16 U-35):
// unplaced-branches notice at the top, synod + presbyteries A to Z in one table,
// and "Add a presbytery" under the table for superusers.
export default async function Structure() {
  const staff = await requireStaff();
  if (!staff.workspace_member) notFound();
  const [structure, me] = await Promise.all([staffRequest("/workspace/structure/"), staffRequest("/workspace/me/")]);
  if (structure.status === 401 || me.status === 401) redirect("/dashboard/login");
  if (structure.status === 403) notFound();
  if (structure.status !== 200 || me.status !== 200) throw new Error("The workspace API didn't answer");

  const { presbyteries, synod, positions, unplaced_branches: unplaced } = structure.data;
  const superuser = me.data.is_superuser;
  const myBranch = me.data.branch;
  let branchOffice = null;
  if (myBranch) {
    const { status, data } = await staffRequest(`/workspace/branches/${encodeURIComponent(myBranch.slug)}/`);
    if (status === 200) branchOffice = data;
  }
  const myPresbytery = presbyteries.find((p) => p.slug === me.data.presbytery?.slug);
  const shownPresbyteries = superuser ? presbyteries : myPresbytery ? [myPresbytery] : [];
  const rows = structureRows(synod, shownPresbyteries, positions);

  return (
    <main className="dash-main">
      <PageHeader
        title="Church structure"
        lede="Who holds each office at the synod, presbyteries and your branch."
      />

      {superuser && unplaced.length > 0 && (
        <UnplacedBranches branches={unplaced} presbyteries={presbyteries} superuser={superuser} />
      )}

      <StructureTable rows={rows} canAppoint={superuser} />

      {branchOffice && (
        <section className="ws-branch-offices" aria-labelledby="ws-branch">
          <h2 id="ws-branch" className="dash-subheading">{branchOffice.branch.name}</h2>
          <OfficeList
            positions={positions}
            level="branch"
            officeBearers={branchOffice.office_bearers}
            place={branchOffice.branch}
            scope={{ branch: branchOffice.branch.slug }}
            canAppoint={branchOffice.can_appoint}
          />
          {branchOffice.can_appoint && (
            <p className="dash-help">Office bearers must have an account at your branch. Add elders from Staff.</p>
          )}
        </section>
      )}

      {superuser && (
        <section className="ws-add-presbytery" aria-label="Add a presbytery">
          <AddPresbytery />
        </section>
      )}
    </main>
  );
}
