import { SOCIAL_CARD_SIZE, socialCard } from "@/components/UniversalComponents/social-card";
import { CHURCH_NAME } from "@/Utilities/seo.mjs";

// The picture shown when the website is shared (T41).
export const alt = `${CHURCH_NAME}: one church, many homes.`;
export const size = SOCIAL_CARD_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return socialCard({ title: "One church, many homes.", line: "Branches across Zambia, rooted in the Gospel." });
}
