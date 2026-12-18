// Posts for Facebook and WhatsApp in the staff app (docs/design/SOCIAL.md, stage 1, T33).
// The same addresses as the website's Social posts pages, so the same rules, approval and
// change history apply: /staff/<branch or "national">/posts/...
// Everything here is plain logic, tested in tests/socialPosts.test.mjs.

export const NATIONAL = "national";
export const TITLE_MAX = 200;
export const FACEBOOK_MAX = 5000;
export const WHATSAPP_MAX = 2000;
export const LINK_MAX = 500;
export const NOTE_MAX = 1000;

// Zambia keeps one clock all year, two hours ahead of UTC, so times are worked out by hand and
// read the same on every phone, whatever its own time zone.
const ZAMBIA_MS = 2 * 60 * 60 * 1000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const FACEBOOK_APP = "com.facebook.katana";
export const COPIED_FOR_FACEBOOK = "The words are copied. Paste them in Facebook.";

export const TABS = [
  { value: "drafts", label: "Drafts" },
  { value: "waiting", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "posted", label: "Posted" },
];

export function tabOf(value) {
  return TABS.some((tab) => tab.value === value) ? value : "drafts";
}

export const EMPTY = {
  drafts: "New notices, events, sermons, daily messages and live services make a draft here by themselves.",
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

export function isPostScope(value) {
  return typeof value === "string" && value.length <= 100 && SLUG.test(value);
}

export function postsPath(scope, id, action) {
  const base = `/staff/${encodeURIComponent(scope)}/posts/`;
  if (!id) return action ? `${base}${action}/` : base;
  return `${base}${Number(id)}/${action ? `${action}/` : ""}`;
}

export function listPath(scope, tab) {
  return `${postsPath(scope)}?tab=${tabOf(tab)}`;
}

// The places whose posts this person looks after, from the app's /me/ (post_branches),
// their own branch first.
export function postPlaces(me) {
  const rows = Array.isArray(me?.post_branches) ? me.post_branches.filter((row) => isPostScope(row?.slug)) : [];
  const own = me?.branch?.slug;
  return [...rows].sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)));
  function rank(row) {
    return row.slug === own ? 0 : row.slug === NATIONAL ? 1 : 2;
  }
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n) => String(n).padStart(2, "0");

function inZambia(iso) {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return new Date(at.getTime() + ZAMBIA_MS);
}

// "Saturday 19 December, 14:00" in Zambia's time; the year too when it isn't this year.
export function whenText(iso, now = new Date()) {
  const z = inZambia(iso);
  if (!z) return "";
  const thisYear = new Date(now.getTime() + ZAMBIA_MS).getUTCFullYear();
  const year = z.getUTCFullYear() === thisYear ? "" : ` ${z.getUTCFullYear()}`;
  return `${DAYS[z.getUTCDay()]} ${z.getUTCDate()} ${MONTHS[z.getUTCMonth()]}${year}, ${pad(z.getUTCHours())}:${pad(z.getUTCMinutes())}`;
}

// The planning pickers' values in Zambia's time: { date: "2026-12-19", time: "14:00" }.
export function plannedParts(iso) {
  const z = inZambia(iso);
  if (!z) return { date: "", time: "" };
  return {
    date: `${z.getUTCFullYear()}-${pad(z.getUTCMonth() + 1)}-${pad(z.getUTCDate())}`,
    time: `${pad(z.getUTCHours())}:${pad(z.getUTCMinutes())}`,
  };
}

// The day and time chosen, as the API takes them: "2026-12-19T14:00:00+02:00", or null.
export function plannedFor(date, time) {
  if (!ISO_DAY.test(date ?? "") || !HH_MM.test(time ?? "")) return null;
  const [y, m, d] = date.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return `${date}T${time}:00+02:00`;
}

// Today's date in Zambia, for the date picker's starting day.
export function zambiaToday(now = new Date()) {
  return plannedParts(now.toISOString()).date;
}

export function wentOutOn(post) {
  return [post.posted_whatsapp_at && "WhatsApp", post.posted_facebook_at && "Facebook"].filter(Boolean).join(" and ");
}

// Whether Facebook posts it by itself (T34): planned on the branch's page, or already posted
// there. Then nobody shares it to Facebook or marks Facebook by hand.
export function facebookHandles(post) {
  return post?.facebook_state === "scheduled" || post?.facebook_state === "published";
}

// How the post stands with Facebook, for its screen: { tone, text, url } or null.
export function facebookNote(post, now) {
  if (!post) return null;
  if (post.facebook_state === "published") {
    const url = typeof post.facebook_url === "string" && post.facebook_url.startsWith("https://") ? post.facebook_url : "";
    return { tone: "done", text: "Facebook posted it by itself.", url };
  }
  if (post.facebook_state === "scheduled") {
    return { tone: "done", text: `Facebook posts it by itself, ${whenText(post.planned_for, now)}. Nothing to do on Facebook.`, url: "" };
  }
  if (post.facebook_problem && !post.posted_facebook_at) return { tone: "problem", text: post.facebook_problem, url: "" };
  return null;
}

// A list row's grey line.
export function postSummary(post, now) {
  const bits = [post.source];
  if (post.stage === "posted") bits.push(`Posted on ${wentOutOn(post)}`);
  else if (post.planned_for) bits.push(whenText(post.planned_for, now));
  if (post.stage !== "posted" && post.facebook_state === "scheduled") bits.push("Facebook posts it by itself");
  else if (post.facebook_problem && !post.posted_facebook_at) bits.push("Share on Facebook from the phone");
  return bits.filter(Boolean).join(" · ");
}

// The line under the stage on a post's page.
export function whenLine(post, now) {
  const parts = [];
  if (post.stage === "posted") parts.push(`Posted on ${wentOutOn(post)}`);
  else if (post.planned_for) parts.push(`${post.stage === "missed" ? "Was planned for" : "Goes out"} ${whenText(post.planned_for, now)}`);
  else parts.push("No day or time yet");
  if (post.approved_by_name) parts.push(`Approved by ${post.approved_by_name}`);
  return parts.join(" · ");
}

// The words to share, with the post's link added when the words don't already have it.
export function wordsFor(post, platform) {
  const text = String((platform === "facebook" ? post.facebook_text : post.whatsapp_text) ?? "").trim();
  if (!text) return "";
  const link = String(post.link ?? "").trim();
  return link && !text.includes(link) ? `${text}\n\n${link}` : text;
}

// A safe file name for the picture saved on the phone, from the post's id and the address's
// own ending: "post-12.jpg".
export function pictureName(post) {
  const match = /\.(jpe?g|png|webp)(?:[?#]|$)/i.exec(String(post.picture ?? ""));
  const ext = match ? match[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
  return `post-${Number(post.id)}.${ext}`;
}

export function pictureType(name) {
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export const PICTURE_FROM = {
  upload: "A picture added here.",
  item: "The item's own picture.",
  banner: "The branch's banner, as the item has no picture of its own.",
};

// --- the edit form ---

export function emptyPost() {
  return { title: "", facebook_text: "", whatsapp_text: "", link: "", date: "", time: "" };
}

export function postForm(post) {
  const planned = plannedParts(post.planned_for);
  return {
    title: post.title ?? "",
    facebook_text: post.facebook_text ?? "",
    whatsapp_text: post.whatsapp_text ?? "",
    link: post.link ?? "",
    date: planned.date,
    time: planned.time,
  };
}

const tidy = (value) => String(value ?? "").replace(/\r\n/g, "\n").trim();

export function postErrors(form, now = new Date()) {
  const errors = {};
  const title = tidy(form.title).replace(/\s+/g, " ");
  if (!title) errors.title = "Please give the post a name.";
  else if (title.length > TITLE_MAX) errors.title = `Please keep the name under ${TITLE_MAX} letters.`;
  const facebook = tidy(form.facebook_text);
  const whatsapp = tidy(form.whatsapp_text);
  if (!facebook && !whatsapp) errors.facebook_text = "Please write the words for Facebook, WhatsApp or both.";
  if (facebook.length > FACEBOOK_MAX) errors.facebook_text = `Please keep the Facebook words under ${FACEBOOK_MAX} letters.`;
  if (whatsapp.length > WHATSAPP_MAX) errors.whatsapp_text = `Please keep the WhatsApp words under ${WHATSAPP_MAX} letters.`;
  const link = tidy(form.link);
  if (link && (!/^https?:\/\/\S{4,}$/.test(link) || link.length > LINK_MAX)) {
    errors.link = "Please use a whole web address that starts with http.";
  }
  if (Boolean(form.date) !== Boolean(form.time)) errors.planned_for = "Please choose both a day and a time, or neither.";
  else if (form.date && !plannedFor(form.date, form.time)) errors.planned_for = "Please choose a real day and time.";
  return errors;
}

// Only the new time is checked against the clock, as on the server, so a post planned for
// this morning can still be edited.
export function plannedTooEarly(form, original, now = new Date()) {
  const when = plannedFor(form.date, form.time);
  if (!when) return false;
  if (original && original.date === form.date && original.time === form.time) return false;
  return new Date(when).getTime() < now.getTime() - 5 * 60 * 1000;
}

export function postPayload(form) {
  return {
    title: tidy(form.title).replace(/\s+/g, " "),
    facebook_text: tidy(form.facebook_text),
    whatsapp_text: tidy(form.whatsapp_text),
    link: tidy(form.link),
    planned_for: plannedFor(form.date, form.time),
  };
}

// What the API said about a step (send, approve, send back, mark): one sentence.
export function stepProblem(status, data) {
  if (status === 0) return "You're offline. Nothing changed: try again when you're back online.";
  if (status === 401) return "Please sign in as staff again, on the You page.";
  if (status === 404) return "This post couldn't be found. Someone may have deleted it.";
  if ((status === 403 || status === 409) && typeof data?.detail === "string") return data.detail;
  if (status === 403) return "You can't do this for this branch's posts.";
  if (status === 400 && data && typeof data === "object") {
    const first = Object.values(data).flat().find((value) => typeof value === "string");
    if (first) return first;
  }
  return "Nothing changed. Please try again in a moment.";
}

// --- reminders: the phone reminds the person who planned a post when it is due ---

export const POST_REMINDER_PREFIX = "upcz-post-";

export function postReminderId(scope, id) {
  return `${POST_REMINDER_PREFIX}${scope}-${Number(id)}`;
}

// What to schedule: one reminder at the planned time for each of this person's planned posts
// still to go out. Never in the past.
export function postReminderPlan(posts, scope, now = new Date()) {
  const plans = [];
  for (const post of Array.isArray(posts) ? posts : []) {
    if (!post?.planned_by_me || !post.planned_for || post.posted_whatsapp_at || post.posted_facebook_at) continue;
    const at = new Date(post.planned_for);
    if (Number.isNaN(at.getTime()) || at <= now) continue;
    const ready = post.status === "approved";
    // Facebook posts it by itself (T34): a reminder only for WhatsApp, if it has words for it.
    const byItself = facebookHandles(post);
    if (byItself && !String(post.whatsapp_text ?? "").trim()) continue;
    plans.push({
      id: postReminderId(scope, post.id),
      at,
      title: `Time to post: ${post.title}`,
      body: !ready
        ? "It hasn't been approved yet. Open it to see where it stands."
        : byItself
          ? "Facebook posts it by itself. Open it and tap Post to WhatsApp."
          : "Open it and tap Post to WhatsApp or Post to Facebook.",
      data: { postId: String(post.id), scope, planned_for: post.planned_for },
    });
  }
  return plans;
}

// Pure: of the reminders on the phone, which of this place's post reminders to cancel (gone,
// moved or posted) and which plans to schedule (new or moved). Other reminders are left alone.
export function reconcilePostReminders(pending, plans, scope) {
  const wanted = new Map(plans.map((plan) => [plan.id, plan]));
  const have = new Map();
  const cancel = [];
  for (const item of pending) {
    const extra = item.extra;
    if (!String(item.id).startsWith(POST_REMINDER_PREFIX) || !extra || extra.scope !== scope) continue;
    const plan = wanted.get(item.id);
    if (!plan || plan.data.planned_for !== extra.planned_for) cancel.push(item.id);
    else have.set(item.id, true);
  }
  return { cancel, schedule: plans.filter((plan) => !have.has(plan.id)) };
}

// Opening a reminder: the post it is about, or null.
export function postFromReminder(data) {
  const id = String(data?.postId ?? "");
  return /^\d{1,10}$/.test(id) && isPostScope(data?.scope) ? { id, scope: data.scope } : null;
}
