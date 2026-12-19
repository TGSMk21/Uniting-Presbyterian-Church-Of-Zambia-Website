// The shared workspace in the app (docs/tasks/T40-workspace-in-the-app.md): meetings, work to
// prepare, documents and notifications, from the same /workspace/ addresses as the website's
// dashboard, so the same rules apply. Staff pages stay in English. Plain logic, tested in
// tests/workspace.test.mjs.
import { shortDate } from "./staffContent.js";

const ID = /^\d{1,10}$/;
// Zambia keeps UTC+2 all year, as the server's own messages do.
const ZAMBIA_MS = 2 * 60 * 60 * 1000;

export const NOTE_MAX = 1000;

export const ATTENDING = "attending";
export const APOLOGIES = "apologies";

export const MEETING_TABS = [{ value: "coming", label: "Coming up" }, { value: "past", label: "Past" }];
export const WORK_TABS = [{ value: "mine", label: "Yours to prepare" }, { value: "review", label: "To check" }];
export const DOCUMENT_TABS = [{ value: "shared", label: "Shared with you" }, { value: "mine", label: "Yours" }];

export function oneOf(value, tabs) {
  return tabs.some((tab) => tab.value === value) ? value : tabs[0].value;
}

function id(value) {
  return ID.test(String(value ?? "")) ? String(value) : "";
}

// --- addresses ---

export function meetingsPath(meetingId, action) {
  const one = id(meetingId);
  return `/workspace/meetings/${one ? `${one}/` : ""}${one && action ? `${action}/` : ""}`;
}

export function meetingsListPath(tab) {
  return `/workspace/meetings/?mine=1${tab === "past" ? "&when=past" : ""}`;
}

export function workPath(workId, action) {
  const one = id(workId);
  return `/workspace/deliverables/${one ? `${one}/` : ""}${one && action ? `${action}/` : ""}`;
}

export function workListPath(tab) {
  return `/workspace/deliverables/?${tab === "review" ? "review=1" : "mine=1"}`;
}

export function documentsPath(documentId, action) {
  const one = id(documentId);
  return `/workspace/documents/${one ? `${one}/` : ""}${one && action ? `${action}/` : ""}`;
}

export function documentsListPath(tab, query = "") {
  const q = String(query ?? "").trim().slice(0, 80);
  return `/workspace/documents/?view=${tab === "mine" ? "mine" : "shared"}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
}

export const ATTENTION_PATH = "/workspace/attention/";
export const NOTIFICATIONS_PATH = "/workspace/notifications/";

export function notificationPath(notificationId) {
  const one = id(notificationId);
  return one ? `${NOTIFICATIONS_PATH}${one}/read/` : `${NOTIFICATIONS_PATH}read-all/`;
}

// --- times and places ---


function zambia(iso) {
  const time = Date.parse(String(iso ?? ""));
  return Number.isNaN(time) ? null : new Date(time + ZAMBIA_MS);
}

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function clock(date) {
  return date.toISOString().slice(11, 16);
}

// The day in Zambia, as "2026-12-24".
export function zambiaDay(now = new Date()) {
  return isoDay(new Date(now.getTime() + ZAMBIA_MS));
}

// "Thu 24 Dec, 10:00 to 12:00", with "Today" or "Tomorrow" for those days.
export function meetingWhen(meeting, now = new Date()) {
  const start = zambia(meeting?.starts_at);
  if (!start) return "";
  const day = isoDay(start);
  const today = zambiaDay(now);
  const tomorrow = isoDay(new Date(Date.parse(`${today}T00:00:00Z`) + 24 * 60 * 60 * 1000));
  const label = day === today ? "Today" : day === tomorrow ? "Tomorrow" : shortDate(day, Number(today.slice(0, 4)));
  const end = zambia(meeting?.ends_at);
  const hours = end && isoDay(end) === day ? `${clock(start)} to ${clock(end)}` : clock(start);
  return `${label}, ${hours}`;
}

// "Church hall, Kabwata" or "Online, Lusaka Presbytery".
export function meetingWhere(meeting) {
  const venue = String(meeting?.venue ?? "").trim() || (meeting?.online_link ? "Online" : "");
  return [venue, String(meeting?.place_title ?? "").trim()].filter(Boolean).join(", ");
}

// Only a video call's https address opens.
export function joinLink(meeting) {
  const link = String(meeting?.online_link ?? "");
  return /^https:\/\/[^\s/]+\.[^\s]+$/.test(link) ? link : "";
}

// --- replies ---

const RESPONSES = { attending: "Attending", apologies: "Sending apologies", pending: "No reply yet" };

export function responseLabel(response) {
  return RESPONSES[response] ?? "";
}

// What the meeting's card says: cancelled or held first, then this person's reply.
export function meetingTag(meeting) {
  if (meeting?.status === "cancelled") return { text: "Cancelled", tone: "red" };
  if (meeting?.status === "held") return { text: "Held", tone: "ink2" };
  if (meeting?.my_response === "pending" && !meeting?.has_started) return { text: "No reply yet", tone: "tint" };
  if (meeting?.my_response === "apologies") return { text: "Sending apologies", tone: "ink2" };
  if (meeting?.my_response === "attending") return { text: "Attending", tone: "success" };
  return null;
}

// Whether this person can still answer: invited, scheduled and not yet started.
export function mayRespond(meeting) {
  return Boolean(meeting && meeting.my_response && meeting.status === "scheduled" && !meeting.has_started);
}

// "6 attending, 2 sending apologies, 3 no reply yet."
export function attendeeCounts(attendees) {
  const counts = { attending: 0, apologies: 0, pending: 0 };
  for (const row of Array.isArray(attendees) ? attendees : []) if (row?.response in counts) counts[row.response] += 1;
  const parts = [];
  if (counts.attending) parts.push(`${counts.attending} attending`);
  if (counts.apologies) parts.push(`${counts.apologies} sending apologies`);
  if (counts.pending) parts.push(`${counts.pending} no reply yet`);
  return parts.length ? `${parts.join(", ")}.` : "";
}

// --- work to prepare ---

export function isOpen(work) {
  return work?.status === "todo" || work?.status === "changes";
}

// Where a piece of work stands, in a few words.
export function workTag(work, today = zambiaDay()) {
  const year = Number(String(today).slice(0, 4));
  const due = shortDate(work?.due_on, year);
  if (work?.status === "accepted") return { text: "Accepted", tone: "success" };
  if (work?.status === "submitted") return { text: "Handed in", tone: "ink2" };
  if (work?.status === "changes") return { text: "Sent back for changes", tone: "red" };
  if (work?.overdue || (work?.due_on && work.due_on < today)) return { text: `Overdue, was due ${due}`, tone: "red" };
  if (work?.due_on === today) return { text: "Due today", tone: "tint" };
  const tomorrow = isoDay(new Date(Date.parse(`${today}T00:00:00Z`) + 24 * 60 * 60 * 1000));
  if (work?.due_on === tomorrow) return { text: "Due tomorrow", tone: "tint" };
  return { text: due ? `Due ${due}` : "To do", tone: "ink2" };
}

// "For Session meeting, Thu 24 Dec" under a piece of work.
export function workFor(work, now = new Date()) {
  const meeting = work?.meeting;
  if (!meeting?.title) return "";
  const when = meetingWhen(meeting, now).split(",")[0];
  return when ? `For ${meeting.title}, ${when}` : `For ${meeting.title}`;
}

// What is sent when handing work in: a note and, if chosen, one of this person's documents.
export function handInBody(note, documentId) {
  const body = { note: String(note ?? "").trim().slice(0, NOTE_MAX) };
  if (id(documentId)) body.document = Number(documentId);
  return body;
}

// Checking someone's work: accept, or send it back with a note saying what to change.
export function reviewBody(decision, note) {
  return { decision: decision === "accept" ? "accept" : "changes", note: String(note ?? "").trim().slice(0, NOTE_MAX) };
}

// --- documents ---

const KINDS = {
  written: "Written here", docx: "Word", pdf: "PDF", xlsx: "Excel", pptx: "PowerPoint", image: "Picture", txt: "Text",
};

export function documentKind(fileType) {
  return KINDS[fileType] ?? "File";
}

// Whether the app shows it itself: written text, Word and text files. Everything else opens on
// the dashboard, where the person is signed in to download it.
export function readsInApp(fileType) {
  return fileType === "written" || fileType === "docx" || fileType === "txt";
}

// The preview answer made safe: { text } or { blocks } or { none }.
export function previewOf(answer) {
  if (typeof answer?.text === "string") return { text: answer.text };
  if (Array.isArray(answer?.blocks)) {
    const blocks = [];
    for (const block of answer.blocks) {
      if (block?.type === "table" && Array.isArray(block.rows)) {
        blocks.push({ type: "table", rows: block.rows.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "")) : [])) });
      } else if (block?.type === "more") {
        blocks.push({ type: "more" });
      } else if (["heading", "paragraph", "item"].includes(block?.type) && Array.isArray(block.runs)) {
        const runs = block.runs.filter((run) => typeof run?.text === "string")
          .map((run) => ({ text: run.text, b: Boolean(run.b), i: Boolean(run.i), u: Boolean(run.u) }));
        if (runs.length) blocks.push({ type: block.type, level: Number(block.level) || 1, runs });
      }
    }
    return { blocks };
  }
  return { none: true };
}

// "Updated Thu 24 Dec by Mary Banda" (or "by you").
export function documentLine(document, now = new Date()) {
  const day = zambia(document?.updated_at);
  const when = day ? shortDate(isoDay(day), Number(zambiaDay(now).slice(0, 4))) : "";
  const who = document?.is_mine ? "you" : String(document?.owner ?? "").trim();
  return [when ? `Updated ${when}` : "", who ? `by ${who}` : ""].filter(Boolean).join(" ");
}

// --- notifications and links ---

// A dashboard link the app opens itself: a meeting, work to prepare or a document. Anything else
// stays on the website.
export function workspaceRoute(link) {
  const text = String(link ?? "");
  let found = text.match(/^\/dashboard\/meetings\/(\d{1,10})\/?$/);
  if (found) return { pathname: "/staff/meeting", params: { id: found[1] } };
  found = text.match(/^\/dashboard\/documents\/(\d{1,10})\/?$/);
  if (found) return { pathname: "/staff/document", params: { id: found[1] } };
  if (/^\/dashboard\/deliverables\/?(\?.*)?$/.test(text)) return { pathname: "/staff/work", params: {} };
  if (/^\/dashboard\/meetings\/?$/.test(text)) return { pathname: "/staff/meetings", params: {} };
  if (/^\/dashboard\/documents\/?$/.test(text)) return { pathname: "/staff/documents", params: {} };
  return null;
}

// "Today, 14:05", "Yesterday" or "Thu 24 Dec".
export function whenAgo(iso, now = new Date()) {
  const at = zambia(iso);
  if (!at) return "";
  const day = isoDay(at);
  const today = zambiaDay(now);
  if (day === today) return `Today, ${clock(at)}`;
  const yesterday = isoDay(new Date(Date.parse(`${today}T00:00:00Z`) - 24 * 60 * 60 * 1000));
  if (day === yesterday) return "Yesterday";
  return shortDate(day, Number(today.slice(0, 4)));
}

// The overview's lines: what needs this person, each with a count.
export function attentionRows(attention) {
  const a = attention ?? {};
  const work = Array.isArray(a.deliverables) ? a.deliverables.length : 0;
  return [
    { key: "meetings", title: "Meetings", count: Number(a.answer_needed) || 0, detail: a.answer_needed ? `${a.answer_needed} to answer` : "Coming up and past" },
    { key: "work", title: "Work to prepare", count: work, detail: work ? `${work === 5 ? "5 or more" : work} open` : "Nothing due" },
    { key: "review", title: "To check", count: Number(a.to_review) || 0, detail: a.to_review ? `${a.to_review} handed in to you` : "Nothing handed in to you" },
    { key: "documents", title: "Documents", count: Number(a.unread_documents) || 0, detail: a.unread_documents ? `${a.unread_documents} not opened yet` : "Shared with you and yours" },
  ];
}

// The workspace's problems, as sentences.
export function workspaceProblem(status, data) {
  if (status === 0) return "You're offline. Nothing changed: try again when you're back online.";
  if (status === 401) return "Please sign in as staff again, on the You page.";
  if (status === 404) return "This couldn't be found. It may have been removed or not shared with you.";
  if (status === 403 && typeof data?.detail === "string") return data.detail;
  if (status === 403) return "The workspace is for ministers, elders and office holders.";
  if (status === 400 && data && typeof data === "object") {
    const first = Object.values(data).flat().find((value) => typeof value === "string");
    if (first) return first;
  }
  return "Nothing changed. Please try again in a moment.";
}

// When a page's own item couldn't be loaded.
export function loadingProblem(status, data) {
  if (status === 0) return "You're offline. Pull down to try again when you're back online.";
  if (status >= 500) return "This couldn't be loaded just now. Pull down to try again.";
  return workspaceProblem(status, data);
}

// --- Meetings that repeat (T43) ---------------------------------------------------------

// "Every month on the first Tuesday. Meeting 2 of 12."
export function seriesLine(series) {
  if (!series?.words) return "";
  return series.total > 1 ? `${series.words}. Meeting ${series.number} of ${series.total}.` : `${series.words}.`;
}

// "the one after it" or "the 3 after it", for the scheduled meetings after this one.
export function afterIt(n) {
  return n === 1 ? "the one after it" : `the ${n} after it`;
}

// The answer's body: the same answer for the rest of the series only when asked and possible.
export function answerBody(response, meeting, forTheRest) {
  return { response, scope: forTheRest && (meeting?.series?.following ?? 0) > 0 ? "following" : "this" };
}
