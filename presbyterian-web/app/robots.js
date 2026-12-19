import { robotsRules } from "@/Utilities/seo.mjs";

// /robots.txt (T41): search engines may read every public page, not the staff dashboard.
export default function robots() {
  return robotsRules();
}
