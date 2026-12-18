// Posts for Facebook and WhatsApp, and the church's and branches' links (docs/design/SOCIAL.md,
// T32). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import {
  branchSocialLinks, isSocialLink, socialLinkProblem, socialLinks, youtubeChannelLink,
} from "../Utilities/socialLinks.mjs";
import {
  isPostId, isPostScope, plannedInputs, postFailure, postFromForm, postSummary, postsHref, scopeName, stageLabel,
  summaryText, tabOf, wentOutOn, whenText,
} from "../Utilities/socialPosts.mjs";
import { detailsFailure, detailsFromForm } from "../Utilities/branchDetails.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function form(entries) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

// --- Links ---------------------------------------------------------------------------------------

test("only real Facebook, WhatsApp and YouTube addresses count", () => {
  for (const good of ["https://www.facebook.com/upcz.chilanga", "https://facebook.com/profile.php?id=1", "https://fb.com/upcz"]) {
    assert.ok(isSocialLink("facebook", good), good);
  }
  for (const bad of ["http://www.facebook.com/upcz", "https://www.facebook.com/", "https://facebook.com.evil.example/x",
    "https://user:pw@facebook.com/x", "https://facebook.com:8443/x", "javascript:alert(1)", "facebook.com/upcz", "https://www.facebook.com/a b"]) {
    assert.ok(!isSocialLink("facebook", bad), bad);
  }
  assert.ok(isSocialLink("whatsapp", "https://whatsapp.com/channel/0029VaABC"));
  assert.ok(isSocialLink("whatsapp", "https://chat.whatsapp.com/AbCdEf123"));
  assert.ok(!isSocialLink("whatsapp", "https://whatsapp.com/download"));
  assert.ok(!isSocialLink("whatsapp", "https://chat.whatsapp.com/a/b"));
  assert.ok(!isSocialLink("whatsapp", "https://wa.me/260977000000"));
  assert.ok(isSocialLink("youtube", "https://www.youtube.com/@upcz"));
  assert.ok(!isSocialLink("youtube", "https://youtu.be/abc"));
  assert.ok(!isSocialLink("other", "https://www.facebook.com/upcz"));
});

test("an empty link is fine; a wrong one says what to paste", () => {
  assert.equal(socialLinkProblem("facebook", "  "), null);
  assert.match(socialLinkProblem("facebook", "upcz"), /Facebook page/);
  assert.match(socialLinkProblem("whatsapp", "https://example.com"), /WhatsApp channel/);
});

test("the footer gets only the links that are set and real, in a fixed order", () => {
  assert.deepEqual(socialLinks({ youtube: "https://www.youtube.com/@upcz", facebook: "https://www.facebook.com/upcz", whatsapp: "" }), [
    { kind: "facebook", label: "Facebook", href: "https://www.facebook.com/upcz" },
    { kind: "youtube", label: "YouTube", href: "https://www.youtube.com/@upcz" },
  ]);
  assert.deepEqual(socialLinks({ facebook: "https://evil.example/" }), []);
  assert.deepEqual(socialLinks(), []);
});

test("a branch's YouTube link comes from its channel ID", () => {
  assert.equal(youtubeChannelLink("UCabcdefghijklmnopqrstuv"), "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv");
  assert.equal(youtubeChannelLink("not-a-channel"), "");
  assert.equal(youtubeChannelLink(null), "");
  assert.deepEqual(branchSocialLinks({
    facebook_url: "https://www.facebook.com/alpha", whatsapp_url: "https://whatsapp.com/channel/0029Va",
    youtube_channel_id: "UCabcdefghijklmnopqrstuv",
  }).map((l) => l.kind), ["facebook", "whatsapp", "youtube"]);
  assert.deepEqual(branchSocialLinks(null), []);
});

test("the footer has no links that go nowhere", () => {
  const footer = read("components/UniversalComponents/footer-client.js");
  assert.doesNotMatch(footer, /href="#"[^>]*>(Facebook|YouTube|Privacy|Terms)/);
  assert.doesNotMatch(footer, /aria-label="Facebook">/);
  assert.match(footer, /<Link href="\/privacy">Privacy<\/Link>/);
  assert.match(footer, /rel="noopener noreferrer"/);
  assert.match(read("app/[branch]/layout.js"), /social=\{branchSocialLinks\(data\)\}/);
  assert.match(read("app/(national)/layout.js"), /facebook: f\.facebook_url, whatsapp: f\.whatsapp_url, youtube: f\.youtube_url/);
  assert.match(read("app/[branch]/about/page.js"), /Follow us/);
});

test("the branch details form sends the links, and checks them first", () => {
  const { values, errors } = detailsFromForm(form({
    position: "", facebook_url: " https://www.facebook.com/alpha ", whatsapp_url: "",
  }));
  assert.deepEqual(errors, {});
  assert.equal(values.facebook_url, "https://www.facebook.com/alpha");
  assert.equal(values.whatsapp_url, "");
  const bad = detailsFromForm(form({ position: "Lusaka", facebook_url: "facebook", whatsapp_url: "https://wa.me/1" }));
  assert.deepEqual(Object.keys(bad.errors).sort(), ["facebook_url", "position", "whatsapp_url"]);
  // An older form without the boxes leaves the links alone.
  assert.ok(!("facebook_url" in detailsFromForm(form({ position: "" })).values));
  assert.deepEqual(detailsFailure(400, { whatsapp_url: ["Please paste the link."] }).fields, { whatsapp_url: "Please paste the link." });
});

test("the national contact page edits the church's links", () => {
  const schema = JSON.parse(read("Utilities/pageSchema.json"));
  const fields = JSON.stringify(schema);
  for (const type of ["facebook", "whatsapp", "youtube"]) assert.match(fields, new RegExp(`"type":"${type}"`));
  assert.match(read("components/DashboardComponents/page-editor.js"), /SOCIAL_PLACEHOLDER\[type\]/);
});

// --- Posts ---------------------------------------------------------------------------------------

test("the menu link goes to the person's own posts", () => {
  assert.equal(postsHref({ posts: "chilanga" }), "/dashboard/social/chilanga");
  assert.equal(postsHref({ posts: "national" }), "/dashboard/social/national");
  assert.equal(postsHref({ posts: "all" }), "/dashboard/social");
  assert.equal(postsHref({ posts: null }), null);
  assert.equal(postsHref({ posts: "../x" }), null);
  assert.equal(postsHref(null), null);
});

test("addresses only take a real scope and post number", () => {
  assert.ok(isPostScope("chilanga") && isPostScope("national") && isPostScope("st-andrews"));
  assert.ok(!isPostScope("../etc") && !isPostScope("A") && !isPostScope(""));
  assert.ok(isPostId("12") && !isPostId("0") && !isPostId("1x") && !isPostId("-1"));
  assert.equal(tabOf("posted"), "posted");
  assert.equal(tabOf("whatever"), "drafts");
  assert.equal(scopeName("national"), "The national church");
  assert.equal(scopeName("alpha", "Alpha"), "Alpha");
});

test("each stage has words and a colour", () => {
  assert.deepEqual(stageLabel("missed"), { text: "Missed", tone: "danger" });
  assert.deepEqual(stageLabel("waiting"), { text: "Waiting for approval", tone: "warning" });
  assert.deepEqual(stageLabel("nonsense"), { text: "Draft", tone: "neutral" });
});

test("times are shown and typed in Zambia's time", () => {
  assert.equal(whenText("2026-12-19T12:00:00Z"), "Saturday 19 December, 14:00");
  assert.equal(whenText(null), "");
  assert.deepEqual(plannedInputs("2026-12-19T22:30:00Z"), { date: "2026-12-20", time: "00:30" });
  assert.deepEqual(plannedInputs(null), { date: "", time: "" });
});

test("the editor's boxes become what the API takes", () => {
  const { values, errors } = postFromForm(form({
    title: "  Harvest   Sunday ", facebook_text: "Come.\r\nAll welcome.", whatsapp_text: "", link: "https://upcz.example/alpha",
    planned_date: "2026-12-19", planned_time: "14:00",
  }));
  assert.deepEqual(errors, {});
  assert.deepEqual(values, {
    title: "Harvest Sunday", facebook_text: "Come.\nAll welcome.", whatsapp_text: "", link: "https://upcz.example/alpha",
    planned_for: "2026-12-19T14:00:00+02:00",
  });
  assert.equal(postFromForm(form({ title: "A", whatsapp_text: "B" })).values.planned_for, null, "no time clears it");
  assert.deepEqual(postFromForm(form({ title: "A", whatsapp_text: "B", link: "http://localhost:3000/alpha" })).errors, {});
  for (const bad of ["ftp://x.org", "javascript:alert(1)", "https://", "https://a b"]) {
    assert.ok(postFromForm(form({ title: "A", whatsapp_text: "B", link: bad })).errors.link, bad);
  }
});

test("the editor catches what it can before sending", () => {
  const { errors } = postFromForm(form({ title: " ", link: "upcz.example/alpha", planned_date: "2026-12-19" }));
  assert.deepEqual(Object.keys(errors).sort(), ["facebook_text", "link", "planned_for", "title"]);
  assert.match(postFromForm(form({ title: "A", facebook_text: "B", planned_date: "2026-02-30", planned_time: "10:00" })).errors.planned_for, /real day/);
});

test("the API's complaints land in the right box", () => {
  assert.deepEqual(postFailure(400, { planned_for: ["Please choose a time that hasn't passed."], other: ["Odd."] }), {
    error: "Odd.", fields: { planned_for: "Please choose a time that hasn't passed." },
  });
  assert.deepEqual(postFailure(401), { signedOut: true });
  assert.match(postFailure(409, { detail: "This post has gone out, so it can't be changed." }).error, /gone out/);
  assert.match(postFailure(404).error, /couldn't be found/);
  assert.match(postFailure(500).error, /Nothing was saved/);
});

test("rows and the summary read plainly", () => {
  const posted = { source: "From an event", stage: "posted", posted_whatsapp_at: "x", posted_facebook_at: "y" };
  assert.equal(wentOutOn(posted), "WhatsApp and Facebook");
  assert.equal(postSummary(posted), "From an event · Posted on WhatsApp and Facebook");
  assert.equal(postSummary({ source: "Written here", stage: "planned", planned_for: "2026-12-19T12:00:00Z" }),
    "Written here · Saturday 19 December, 14:00");
  assert.equal(summaryText({ waiting: 2, sent_back: 0, missed: 1 }), "2 waiting for approval · 1 missed");
  assert.equal(summaryText(null), "");
});

test("the Social posts pages are there, and the picture download only passes pictures on", () => {
  for (const page of ["page.js", "[scope]/page.js", "[scope]/new/page.js", "[scope]/[id]/page.js", "[scope]/calendar/page.js"]) {
    assert.ok(existsSync(new URL(`../app/dashboard/(staff)/social/${page}`, import.meta.url)), page);
  }
  const route = read("app/dashboard/(staff)/social/[scope]/[id]/picture/route.js");
  assert.match(route, /downloadGate/);
  assert.match(route, /PICTURE_TYPES\.has\(type\)/);
  assert.match(route, /"X-Content-Type-Options": "nosniff"/);
  const actions = read("app/dashboard/social-actions.js");
  assert.match(actions, /^"use server";/);
  assert.match(actions, /isPostScope\(scope\)/);
});
