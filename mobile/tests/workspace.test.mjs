// The shared workspace in the app (T40): addresses, times in Zambia, replies, work, documents
// and which dashboard links open in the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOCUMENT_TABS, MEETING_TABS, WORK_TABS, attendeeCounts, attentionRows, documentKind, documentLine, documentsListPath,
  documentsPath, handInBody, joinLink, mayRespond, meetingTag, meetingWhen, meetingWhere, meetingsListPath, meetingsPath,
  notificationPath, oneOf, previewOf, readsInApp, responseLabel, reviewBody, whenAgo, workFor, workListPath, workPath,
  workTag, workspaceProblem, workspaceRoute, zambiaDay, loadingProblem,
} from "../src/lib/workspace.js";

// 10:00 in Zambia on Wed 10 March 2027 is 08:00 UTC.
const now = new Date("2027-03-10T08:00:00Z");

test("the addresses match the server's, and only numbers make an id", () => {
  assert.equal(meetingsPath(), "/workspace/meetings/");
  assert.equal(meetingsPath(4), "/workspace/meetings/4/");
  assert.equal(meetingsPath("4", "respond"), "/workspace/meetings/4/respond/");
  assert.equal(meetingsPath("../x", "respond"), "/workspace/meetings/");
  assert.equal(meetingsListPath("coming"), "/workspace/meetings/?mine=1");
  assert.equal(meetingsListPath("past"), "/workspace/meetings/?mine=1&when=past");
  assert.equal(workPath(9, "submit"), "/workspace/deliverables/9/submit/");
  assert.equal(workListPath("mine"), "/workspace/deliverables/?mine=1");
  assert.equal(workListPath("review"), "/workspace/deliverables/?review=1");
  assert.equal(documentsPath(3, "preview"), "/workspace/documents/3/preview/");
  assert.equal(documentsListPath("shared"), "/workspace/documents/?view=shared");
  assert.equal(documentsListPath("mine", " budget & plan "), "/workspace/documents/?view=mine&q=budget%20%26%20plan");
  assert.equal(notificationPath(5), "/workspace/notifications/5/read/");
  assert.equal(notificationPath(), "/workspace/notifications/read-all/");
});

test("tabs fall back to the first", () => {
  assert.equal(oneOf("past", MEETING_TABS), "past");
  assert.equal(oneOf("nonsense", MEETING_TABS), "coming");
  assert.equal(oneOf(undefined, WORK_TABS), "mine");
  assert.equal(oneOf("mine", DOCUMENT_TABS), "mine");
});

test("meeting times are Zambia's, with today and tomorrow named", () => {
  assert.equal(zambiaDay(new Date("2027-03-10T22:30:00Z")), "2027-03-11", "half past midnight in Lusaka");
  assert.equal(meetingWhen({ starts_at: "2027-03-10T12:00:00Z", ends_at: "2027-03-10T14:30:00Z" }, now), "Today, 14:00 to 16:30");
  assert.equal(meetingWhen({ starts_at: "2027-03-11T07:00:00+00:00" }, now), "Tomorrow, 09:00");
  assert.equal(meetingWhen({ starts_at: "2027-03-12T07:00:00Z", ends_at: "2027-03-13T07:00:00Z" }, now), "Fri 12 Mar, 09:00", "an end on another day is left out");
  assert.equal(meetingWhen({ starts_at: "2028-01-04T07:00:00Z" }, now), "Tue 4 Jan 2028, 09:00");
  assert.equal(meetingWhen({ starts_at: "soon" }, now), "");
});

test("where a meeting is, and only https video calls open", () => {
  assert.equal(meetingWhere({ venue: "Church hall", place_title: "A1" }), "Church hall, A1");
  assert.equal(meetingWhere({ venue: "", online_link: "https://meet.example.org/x", place_title: "North Presbytery" }), "Online, North Presbytery");
  assert.equal(meetingWhere({ place_title: "Synod of Zambia" }), "Synod of Zambia");
  assert.equal(joinLink({ online_link: "https://meet.example.org/abc" }), "https://meet.example.org/abc");
  for (const bad of ["http://meet.example.org/abc", "javascript:alert(1)", "https://", "", null]) {
    assert.equal(joinLink({ online_link: bad }), "", String(bad));
  }
});

test("replies and the meeting's tag", () => {
  assert.equal(responseLabel("attending"), "Attending");
  assert.equal(responseLabel("apologies"), "Sending apologies");
  assert.equal(responseLabel("pending"), "No reply yet");
  assert.equal(responseLabel("x"), "");
  assert.deepEqual(meetingTag({ status: "cancelled", my_response: "attending" }), { text: "Cancelled", tone: "red" });
  assert.deepEqual(meetingTag({ status: "scheduled", my_response: "pending" }), { text: "No reply yet", tone: "tint" });
  assert.equal(meetingTag({ status: "scheduled", my_response: "pending", has_started: true }), null, "too late to ask");
  assert.deepEqual(meetingTag({ status: "scheduled", my_response: "attending" }), { text: "Attending", tone: "success" });
  assert.equal(meetingTag({ status: "scheduled", my_response: null }), null, "not invited");
  assert.equal(mayRespond({ status: "scheduled", my_response: "pending", has_started: false }), true);
  assert.equal(mayRespond({ status: "scheduled", my_response: null }), false);
  assert.equal(mayRespond({ status: "cancelled", my_response: "pending" }), false);
  assert.equal(mayRespond({ status: "scheduled", my_response: "attending", has_started: true }), false);
  assert.equal(attendeeCounts([{ response: "attending" }, { response: "attending" }, { response: "pending" }]), "2 attending, 1 no reply yet.");
  assert.equal(attendeeCounts([]), "");
});

test("where work stands", () => {
  const today = "2027-03-10";
  assert.deepEqual(workTag({ status: "todo", due_on: "2027-03-12" }, today), { text: "Due Fri 12 Mar", tone: "ink2" });
  assert.deepEqual(workTag({ status: "todo", due_on: today }, today), { text: "Due today", tone: "tint" });
  assert.deepEqual(workTag({ status: "todo", due_on: "2027-03-11" }, today), { text: "Due tomorrow", tone: "tint" });
  assert.deepEqual(workTag({ status: "todo", due_on: "2027-03-08", overdue: true }, today), { text: "Overdue, was due Mon 8 Mar", tone: "red" });
  assert.deepEqual(workTag({ status: "changes", due_on: "2027-03-08" }, today), { text: "Sent back for changes", tone: "red" });
  assert.deepEqual(workTag({ status: "submitted" }, today), { text: "Handed in", tone: "ink2" });
  assert.deepEqual(workTag({ status: "accepted" }, today), { text: "Accepted", tone: "success" });
  assert.equal(workFor({ meeting: { title: "Session meeting", starts_at: "2027-03-11T08:00:00Z" } }, now), "For Session meeting, Tomorrow");
  assert.equal(workFor({}), "");
});

test("handing in and checking send only what the server takes", () => {
  assert.deepEqual(handInBody("  Attached the minutes.  ", "12"), { note: "Attached the minutes.", document: 12 });
  assert.deepEqual(handInBody("", null), { note: "" });
  assert.deepEqual(handInBody("x", "../3"), { note: "x" });
  assert.equal(handInBody("a".repeat(1200)).note.length, 1000);
  assert.deepEqual(reviewBody("accept", ""), { decision: "accept", note: "" });
  assert.deepEqual(reviewBody("changes", " Add the totals. "), { decision: "changes", note: "Add the totals." });
  assert.deepEqual(reviewBody("anything", "x"), { decision: "changes", note: "x" }, "never accepts by accident");
});

test("documents: what kind, what the app shows itself, and the preview made safe", () => {
  assert.equal(documentKind("docx"), "Word");
  assert.equal(documentKind("written"), "Written here");
  assert.equal(documentKind("odd"), "File");
  assert.equal(readsInApp("docx"), true);
  assert.equal(readsInApp("pdf"), false);
  assert.deepEqual(previewOf({ number: 2, text: "Hello" }), { text: "Hello" });
  assert.deepEqual(previewOf({ number: 1, blocks: null }), { none: true });
  assert.deepEqual(previewOf({
    blocks: [
      { type: "heading", level: 2, runs: [{ text: "Budget", b: true }] },
      { type: "paragraph", runs: [{ text: "Plain " }, { text: "and bold", b: true }, { nope: 1 }] },
      { type: "item", runs: [] },
      { type: "table", rows: [["A", 1], "bad"] },
      { type: "script", runs: [{ text: "x" }] },
      { type: "more" },
    ],
  }), {
    blocks: [
      { type: "heading", level: 2, runs: [{ text: "Budget", b: true, i: false, u: false }] },
      { type: "paragraph", level: 1, runs: [{ text: "Plain ", b: false, i: false, u: false }, { text: "and bold", b: true, i: false, u: false }] },
      { type: "table", rows: [["A", "1"], []] },
      { type: "more" },
    ],
  });
  assert.equal(documentLine({ updated_at: "2027-03-09T10:00:00Z", owner: "Mary Banda" }, now), "Updated Tue 9 Mar by Mary Banda");
  assert.equal(documentLine({ updated_at: "2027-03-09T10:00:00Z", owner: "Me", is_mine: true }, now), "Updated Tue 9 Mar by you");
});

test("dashboard links for the workspace open in the app; the rest stay on the website", () => {
  assert.deepEqual(workspaceRoute("/dashboard/meetings/12"), { pathname: "/staff/meeting", params: { id: "12" } });
  assert.deepEqual(workspaceRoute("/dashboard/documents/7/"), { pathname: "/staff/document", params: { id: "7" } });
  assert.deepEqual(workspaceRoute("/dashboard/deliverables"), { pathname: "/staff/work", params: {} });
  assert.deepEqual(workspaceRoute("/dashboard/deliverables?review=1"), { pathname: "/staff/work", params: {} });
  assert.deepEqual(workspaceRoute("/dashboard/meetings"), { pathname: "/staff/meetings", params: {} });
  for (const other of ["/dashboard/giving", "/dashboard/meetings/12/edit", "/dashboard/meetings/x", "https://x/dashboard/meetings/1", "", null]) {
    assert.equal(workspaceRoute(other), null, String(other));
  }
});

test("when a notification came", () => {
  assert.equal(whenAgo("2027-03-10T07:05:00Z", now), "Today, 09:05");
  assert.equal(whenAgo("2027-03-09T07:05:00Z", now), "Yesterday");
  assert.equal(whenAgo("2027-03-01T07:05:00Z", now), "Mon 1 Mar");
  assert.equal(whenAgo("", now), "");
});

test("the overview's lines", () => {
  const rows = attentionRows({ answer_needed: 2, deliverables: [{}, {}], to_review: 0, unread_documents: 1 });
  assert.deepEqual(rows.map((r) => [r.key, r.count, r.detail]), [
    ["meetings", 2, "2 to answer"],
    ["work", 2, "2 open"],
    ["review", 0, "Nothing handed in to you"],
    ["documents", 1, "1 not opened yet"],
  ]);
  assert.equal(attentionRows(null)[1].detail, "Nothing due");
});

test("problems read as sentences", () => {
  assert.match(workspaceProblem(0), /offline/);
  assert.match(workspaceProblem(401), /sign in as staff again/);
  assert.equal(workspaceProblem(403, { detail: "Someone else checks your own work." }), "Someone else checks your own work.");
  assert.match(workspaceProblem(403), /ministers, elders and office holders/);
  assert.equal(workspaceProblem(400, { note: ["Say what needs changing."] }), "Say what needs changing.");
  for (const status of [0, 401, 403, 404, 400, 500]) assert.match(workspaceProblem(status, {}), /[.?]$/);
});

test("a page that couldn't load says how to try again", () => {
  assert.equal(loadingProblem(0), "You're offline. Pull down to try again when you're back online.");
  assert.equal(loadingProblem(502), "This couldn't be loaded just now. Pull down to try again.");
  assert.match(loadingProblem(404), /couldn't be found/);
});
