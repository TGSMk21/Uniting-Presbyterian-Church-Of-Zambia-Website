import { SOCIAL_CARD_SIZE, socialCard } from "@/components/UniversalComponents/social-card";
import { getBranch } from "@/Services/api";
import { CHURCH_NAME, branchTitle } from "@/Utilities/seo.mjs";

// The picture shown when a branch's page is shared (T41): the branch's name on the church's card.
export const alt = `A branch of the ${CHURCH_NAME}.`;
export const size = SOCIAL_CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }) {
  const { branch } = await params;
  const data = await getBranch(branch);
  if (!data) return socialCard({ title: "Come and worship with us.", line: "Find a branch near you across Zambia for Sunday worship and fellowship." });
  const where = String(data.address ?? "").trim();
  return socialCard({ title: branchTitle(data), line: where || "A branch of the Uniting Presbyterian Church." });
}
