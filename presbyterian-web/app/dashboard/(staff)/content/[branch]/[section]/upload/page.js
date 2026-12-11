import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageHeader from "@/components/DashboardComponents/page-header";
import SermonUpload from "@/components/DashboardComponents/sermon-upload";
import { apiPath, isBranchSlug, ministerChoices, section } from "@/Utilities/branchContent.mjs";
import { sectionChoices } from "../../../../../content-choices";
import { requireStaff, staffRequest } from "../../../../../session";

// Adding a pastor's sermon files, one after another (AGENT_EXECUTION_PLAN.md, Task 4.1).
export default async function UploadFiles({ params }) {
  await requireStaff();
  const { branch, section: name } = await params;
  const spec = section(name);
  if (!spec?.uploads || !isBranchSlug(branch)) notFound();

  // Ask the API first, so nobody chooses files they can't add.
  const [{ status }, { ministers }] = await Promise.all([
    staffRequest(`${apiPath(branch, name)}?page=1`),
    sectionChoices(branch, name),
  ]);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  const back = `/dashboard/content/${branch}/${name}`;
  return (
    <main className="dash-main">
      <PageHeader
        back={{ href: back, label: `Back to ${spec.label.toLowerCase()}` }}
        title="Add sermon files"
        lede={ministers && ministers.length === 0
          ? null
          : "Choose one file or many at once, such as a minister's past sermons. Each file becomes a sermon titled after the file's name, which you can change afterwards. Only your branch's staff can see them."}
      />
      {ministers && ministers.length === 0 ? (
        <p className="dash-text">
          Each sermon comes from one of your ministers, and this branch has none yet.{" "}
          <Link href={`/dashboard/content/${branch}/ministers/new`} prefetch={false}>Add a minister first</Link>.
        </p>
      ) : (
        <FormPage>
          <SermonUpload branch={branch} ministers={ministerChoices(ministers)} listHref={back} />
        </FormPage>
      )}
    </main>
  );
}
