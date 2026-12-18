// Posts for Facebook and WhatsApp (docs/design/SOCIAL.md, stage 1, T32): plain helpers for the
// dashboard's Social posts pages. The API decides who may write, approve and plan each post;
// these only shape what the pages show and send.
import { dayKey, zambiaTime } from "./meetings.mjs";
import { trouble } from "./problems.mjs";

const TIME_ZONE = "Africa/Lusaka";
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const NATIONAL = "national";
export const TITLE_MAX = 200;
export const FACEBOOK_MAX = 5000;
export const WHATSAPP_MAX = 2000;
export const LINK_MAX = 500;
export const NOTE_MAX = 1000;

// A branch's slug, or "national" for the church's own posts.
export function isPostScope(value) {
  return typeof value === "string" && value.length <= 100 && SLUG.test(value);
}

export function isPostId(value) {
  return /^[1-9]\d{0,9}$/.test(String(value ?? ""));
}

// Where the menu's Social posts link goes, from /auth/me/'s "posts": a branch's slug,
// "national", "all" (a superuser picks), or nothing.
export function postsHref(staff) {
  const scope = staff?.posts;
  if (scope === "all") return "/dashboard/social";
  if (isPostScope(scope)) return `/dashboard/social/${scope}`;
  return null;
}

export function scopeName(scope, branchName) {
  return scope === NATIONAL ? "The national church" : branchName || scope;
}

export const TABS = [
  { value: "drafts", label: "Drafts" },
  { value: "waiting", label: "Waiting for approval" },
  { value: "approved", label: "Approved" },
  { value: "posted", label: "Posted" },
];

export function tabOf(value) {
  return TABS.some((tab) => tab.value === value) ? value : "drafts";
}

// How each list reads when it is empty.
export const EMPTY = {
  drafts: "No drafts. New notices, events, sermons, daily messages and live services make one here by themselves.",
  waiting: "Nothing is waiting for the minister.",
  approved: "No approved posts waiting to go out.",
  posted: "Nothing has gone out yet.",
};

const STAGES = {
  draft: { text: "Draft", tone: "neutral" },
  sent_back: { text: "Sent back", tone: "warning" },
  waiting: { text: "Waiting for approval", tone: "warning" },
  approved: { text: "Approved, no time yet", tone: "success" },
  planned: { text: "Planned", tone: "success" },
  posted: { text: "Posted", tone: "success" },
  missed: { text: "Missed", tone: "danger" },
};

export function stageLabel(stage) {
  return STAGES[stage] || STAGES.draft;
}

// "Saturday 19 December, 14:00", in Zambia's time.
export function whenText(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" }).format(date);
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return `${day}, ${clock}`;
}

// The planning boxes' values: { date: "2026-12-19", time: "14:00" }, or empty ones.
export function plannedInputs(iso) {
  if (!iso) return { date: "", time: "" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: "", time: "" };
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return { date: dayKey(iso), time };
}

// Where it has gone: "WhatsApp and Facebook", "WhatsApp", or "".
export function wentOutOn(post) {
  return [post.posted_whatsapp_at && "WhatsApp", post.posted_facebook_at && "Facebook"].filter(Boolean).join(" and ");
}

// A list row's grey line.
export function postSummary(post) {
  const bits = [post.source];
  if (post.stage === "posted") bits.push(`Posted on ${wentOutOn(post)}`);
  else if (post.planned_for) bits.push(whenText(post.planned_for));
  // How it stands with Facebook (T34).
  if (post.stage !== "posted" && post.facebook_state === "scheduled") bits.push("Facebook posts it by itself");
  else if (post.facebook_problem && !post.posted_facebook_at) bits.push("Share on Facebook from the phone");
  return bits.filter(Boolean).join(" · ");
}

function text(formData, key) {
  return String(formData.get(key) ?? "").replace(/\r\n/g, "\n").trim();
}

// The editor's boxes, as the API takes them. Returns { values, errors }.
export function postFromForm(formData) {
  const values = {
    title: text(formData, "title").replace(/\s+/g, " "),
    facebook_text: text(formData, "facebook_text"),
    whatsapp_text: text(formData, "whatsapp_text"),
    link: text(formData, "link"),
  };
  const errors = {};
  if (!values.title) errors.title = "Please give the post a name.";
  if (!values.facebook_text && !values.whatsapp_text) errors.facebook_text = "Please write the words for Facebook, WhatsApp or both.";
  if (values.link && (!/^https?:\/\/\S{4,}$/.test(values.link))) {
    errors.link = "Please use a whole web address that starts with http.";
  }
  const date = text(formData, "planned_date");
  const time = text(formData, "planned_time");
  if (!date && !time) values.planned_for = null;
  else if (!date || !time) errors.planned_for = "Please choose both a day and a time, or leave both empty.";
  else {
    const when = zambiaTime(date, time);
    if (when) values.planned_for = when;
    else errors.planned_for = "Please choose a real day and time.";
  }
  return { values, errors };
}

const BOXES = new Set(["title", "facebook_text", "whatsapp_text", "link", "planned_for", "image", "note"]);

// The API's complaints, by box; anything else in one sentence at the top.
export function postFailure(status, data) {
  if (status === 401) return { signedOut: true };
  if (status === 403) return { error: (data && data.detail) || "You can't do this for this branch's posts.", fields: {} };
  if (status === 404) return { error: "This post couldn't be found. Someone may have deleted it.", fields: {} };
  if (status === 409) return { error: (data && data.detail) || "This post has changed. Reload the page and try again.", fields: {} };
  if (status === 400 && data && typeof data === "object") {
    const fields = {};
    const other = [];
    for (const [key, messages] of Object.entries(data)) {
      const words = [].concat(messages).join(" ");
      if (BOXES.has(key)) fields[key] = words;
      else other.push(words);
    }
    return { error: other.length ? other.join(" ") : null, fields };
  }
  return { error: trouble("Nothing was saved. Please try again in a moment.", status, data), fields: {} };
}

// Words for the summary under the heading.
export function summaryText(counts) {
  if (!counts) return "";
  const bits = [];
  if (counts.waiting) bits.push(`${counts.waiting} waiting for approval`);
  if (counts.sent_back) bits.push(`${counts.sent_back} sent back`);
  if (counts.missed) bits.push(`${counts.missed} missed`);
  if (counts.facebook_problems) bits.push(`${counts.facebook_problems} to share on Facebook from the phone`);
  return bits.join(" · ");
}
