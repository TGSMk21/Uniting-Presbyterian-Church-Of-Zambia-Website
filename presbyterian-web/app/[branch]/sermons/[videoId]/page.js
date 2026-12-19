import VidPlayerPage from "@/components/SermonsComponents/VideoPlayerComponents/player";
import JsonLd from "@/components/UniversalComponents/json-ld";
import { getBranch, getSermonByVideoId } from "@/Services/api";
import { SHARED_OPEN_GRAPH, branchTitle, branchTrail, describe, sermonLd } from "@/Utilities/seo.mjs";
import { plainDashes } from "@/Utilities/plainText.mjs";

// A sermon's own title, description and YouTube picture for search results and link previews (T41).
export async function generateMetadata({ params }) {
  const { branch: slug, videoId } = await params;
  const [sermon, branch] = await Promise.all([getSermonByVideoId(slug, videoId), getBranch(slug)]);
  if (!sermon || !branch) return {};
  const title = plainDashes(sermon.title || "Sermon");
  const description = describe(
    sermon.description || [sermon.series, sermon.reference_verse].filter(Boolean).join(". ") || `A sermon at ${branchTitle(branch)}.`,
  );
  const path = `/${branch.slug}/sermons/${sermon.video_id}`;
  const picture = { url: `https://i.ytimg.com/vi/${sermon.video_id}/hqdefault.jpg`, width: 480, height: 360, alt: title };
  return {
    title: `${title}, ${branchTitle(branch)}`,
    description,
    alternates: { canonical: path },
    openGraph: { ...SHARED_OPEN_GRAPH, type: "video.other", title, description, url: path, images: [picture] },
    twitter: { card: "summary_large_image", title, description, images: [picture.url] },
  };
}

export default async function VidPlayer({ params }) {
  const { branch: slug, videoId } = await params;
  const [sermon, branch] = await Promise.all([getSermonByVideoId(slug, videoId), getBranch(slug)]);
  const structured =
    sermon && branch
      ? [
          sermonLd(sermon, branch),
          branchTrail(branch, [
            { name: "Sermons", path: `/${branch.slug}/sermons` },
            { name: plainDashes(sermon.title || "Sermon"), path: `/${branch.slug}/sermons/${sermon.video_id}` },
          ]),
        ]
      : null;
  return (
    <>
      <JsonLd data={structured} />
      <VidPlayerPage id={videoId} branch={slug} />
    </>
  );
}
