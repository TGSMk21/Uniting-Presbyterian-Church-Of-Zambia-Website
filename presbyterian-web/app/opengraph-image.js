import { SOCIAL_CARD_SIZE, socialCard } from "@/components/UniversalComponents/social-card";
import { CHURCH_NAME } from "@/Utilities/seo.mjs";

// The picture shown when the website is shared (T41).
export const alt = `${CHURCH_NAME}: worship and community across Zambia.`;
export const size = SOCIAL_CARD_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return socialCard({ title: "Come and worship with us.", line: "Find a branch near you across Zambia for Sunday worship and fellowship." });
}
