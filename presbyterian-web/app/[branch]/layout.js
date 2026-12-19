import { notFound } from "next/navigation";
import NavClient from "@/components/UniversalComponents/nav-client";
import FooterClient from "@/components/UniversalComponents/footer-client";
import { MyBranchBar, MyBranchPrompt } from "@/components/UniversalComponents/my-branch";
import { getBranch, getPageContent } from "@/Services/api";
import { pageFields } from "@/Utilities/pageContent.mjs";
import { branchSocialLinks } from "@/Utilities/socialLinks.mjs";
import { CHURCH_NAME, branchPageMeta } from "@/Utilities/seo.mjs";

// The branch's name and a description for any page below that doesn't set its own. Each page
// adds its canonical address (T41). A layout's own title stops the root's pattern reaching the
// pages below, so it names the pattern again.
export async function generateMetadata({ params }) {
  const { branch } = await params;
  const data = await getBranch(branch);
  if (!data) return { title: "Branch not found" };
  const { title, description } = branchPageMeta(data);
  return { title: { default: `${title} | ${CHURCH_NAME}`, template: `%s | ${CHURCH_NAME}` }, description };
}

export default async function BranchLayout({ children, params }) {
  const { branch } = await params;
  const [data, content] = await Promise.all([getBranch(branch), getPageContent(branch)]);
  if (!data) notFound();
  const { footer_text, logo, logo_srcset } = pageFields(
    "branch",
    "home",
    { ...content?.pages?.home, logo: data.logo, logo_srcset: data.logo_srcset },
    { branchName: data.name },
  );

  const base = `/${branch}`;
  const brand = {
    name: data.name,
    sub: "Church",
    href: base,
    description: footer_text,
    logo,
    logoSrcset: logo_srcset,
  };
  const links = [
    { label: "Home", href: base },
    { label: "Sermons", href: `${base}/sermons` },
    { label: "Projects & Events", href: `${base}/projects-and-events` },
    { label: "About", href: `${base}/about` },
  ];
  const contact = { email: data.contact_email };

  return (
    <>
      <NavClient brand={brand} links={links} />
      {children}
      <MyBranchBar slug={branch} name={data.name} />
      <MyBranchPrompt slug={branch} name={data.name} />
      <FooterClient brand={brand} links={links} contact={contact} social={branchSocialLinks(data)} />
    </>
  );
}
