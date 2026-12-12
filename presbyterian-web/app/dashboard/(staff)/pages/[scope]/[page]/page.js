import { notFound, redirect } from "next/navigation";
import FormPage from "@/components/DashboardComponents/form-page";
import PageEditor from "@/components/DashboardComponents/page-editor";
import PageHeader from "@/components/DashboardComponents/page-header";
import { getBranch } from "@/Services/api";
import { pageSchema, scopeKind, viewPath } from "@/Utilities/pageContent.mjs";
import { requireStaff, staffRequest } from "../../../../session";

export default async function EditPage({ params }) {
  await requireStaff();
  const { scope, page } = await params;
  const isNational = scope === "national";
  const schema = pageSchema[scopeKind(scope)][page];
  if (!schema) notFound();

  // The API decides who can edit what; this page only asks it.
  const [{ status, data }, branchData] = await Promise.all([
    staffRequest(`/page-content/${encodeURIComponent(scope)}/${encodeURIComponent(page)}/`),
    isNational ? Promise.resolve(null) : getBranch(scope),
  ]);
  if (status === 401) redirect("/dashboard/login");
  if (status === 403 || status === 404) notFound();
  if (status !== 200) throw new Error(`The staff API answered ${status}`);

  const back = isNational
    ? { href: "/dashboard/pages", label: "Back to national site" }
    : { href: `/dashboard/content/${scope}/pages`, label: "Back to page wording" };

  return (
    <main className="dash-main">
      <PageHeader
        back={back}
        context={isNational ? "National site" : (branchData?.name || scope)}
        title={schema.label}
        lede={`Change any box and save. To go back to the original wording, clear the box and save. Photos save on their own as soon as you confirm them.${data.updated_by ? ` Last edited by ${data.updated_by}.` : ""}`}
      />
      <FormPage>
        <PageEditor
          scope={scope}
          page={page}
          sections={schema.sections}
          values={data.fields}
          viewHref={viewPath(scope, page)}
        />
      </FormPage>
    </main>
  );
}
