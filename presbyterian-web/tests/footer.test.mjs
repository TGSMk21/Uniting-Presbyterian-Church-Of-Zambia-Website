// The site footer (owner's requests, 2026-11-08). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const footer = readFileSync(new URL("../components/UniversalComponents/footer-client.js", import.meta.url), "utf8");

test("the navy footer uses the crest without its white glow", () => {
  assert.ok(existsSync(new URL("../public/crest.png", import.meta.url)));
  assert.match(footer, /<CrestLogo className="footer-crest" \/>/);
  assert.doesNotMatch(footer, /brand\.logo/);
});

test("the footer doesn't show a phone number", () => {
  assert.doesNotMatch(footer, /contact\?\.phone|tel:/);
});

test("the footer has no dead # links or Terms link", () => {
  assert.doesNotMatch(footer, /href="#"/);
  assert.doesNotMatch(footer, />Terms</);
  assert.match(footer, /href="\/privacy"/);
});

test("the footer uses sentence-case groups and names the national church in the copyright row", () => {
  assert.match(footer, />This site</);
  assert.match(footer, />Get in touch</);
  assert.match(footer, /&copy;\s*\{year\}\s*Uniting Presbyterian Church in Zambia/);
});
