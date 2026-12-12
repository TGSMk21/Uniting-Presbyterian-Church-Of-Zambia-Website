// Pure helpers for the single branch hub and superuser branch table (T16, U-34).
import { SECTIONS } from "./branchContent.mjs";

const EXTRA_ROWS = {
  details: {
    label: "Contact details and map",
    summary: "Phone, email, address and where the branch is on the map",
  },
  pages: {
    label: "Page wording",
    summary: "Headings, text and photos on your website's pages",
  },
  media: {
    label: "Media library",
    summary: "Photos, documents and recordings for your branch's staff",
  },
};

const GROUPS = [
  {
    title: "On your website",
    keys: ["announcements", "sermons", "activities", "projects", "ministers", "services", "details", "pages"],
  },
  {
    title: "Daily messages",
    keys: ["messages", "writings"],
  },
  {
    title: "Private to your branch",
    keys: ["media"],
  },
];

function chipsFor(key, overview) {
  if (!overview) return [];
  if (key === "messages") {
    const chips = [];
    if (overview.drafts > 0) {
      chips.push({ text: `${overview.drafts} to check`, tone: "warning" });
    }
    if (overview.tomorrow_published === false) {
      chips.push({ text: "No message for tomorrow", tone: "warning" });
    }
    return chips;
  }
  if (key === "writings" && overview.sermons_waiting > 0) {
    return [{ text: `${overview.sermons_waiting} being read`, tone: "neutral" }];
  }
  return [];
}

export function branchHubSections(slug, overview = null) {
  const base = `/dashboard/content/${encodeURIComponent(slug)}`;
  return GROUPS.map(({ title, keys }) => ({
    title,
    rows: keys.map((key) => {
      const spec = SECTIONS[key] || EXTRA_ROWS[key];
      return {
        key,
        label: spec.label,
        summary: spec.summary,
        href: `${base}/${key}`,
        chips: chipsFor(key, overview),
      };
    }),
  }));
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function branchThingsToCheck(overview) {
  const parts = [];
  if (overview?.drafts > 0) parts.push(`${plural(overview.drafts, "draft", "drafts")} to check`);
  if (overview?.sermons_waiting > 0) {
    parts.push(`${plural(overview.sermons_waiting, "sermon", "sermons")} being read`);
  }
  return parts.length ? parts.join(", ") : "Nothing waiting";
}
