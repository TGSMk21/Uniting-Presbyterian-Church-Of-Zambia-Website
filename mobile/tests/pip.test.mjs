// Unit tests for the in-app video player and floating Picture-in-Picture logic.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PIP_ASPECT,
  PIP_BAR_HEIGHT,
  PIP_BOTTOM_CLEARANCE,
  PIP_MARGIN,
  PIP_TOP_CLEARANCE,
  clampPipPosition,
  initialVideoPlayerState,
  isAllowedEmbedUrl,
  nearestPipCorner,
  normalizeOrigin,
  pipBounds,
  pipCornerPosition,
  pipDimensions,
  videoPlayerStep,
  youtubeEmbedHtml,
  youtubeEmbedUrl,
} from "../src/lib/pip.js";

test("pipDimensions keeps a compact 16:9 card across phone and tablet widths", () => {
  const narrow = pipDimensions(320);
  assert.equal(narrow.width, 184);
  assert.equal(narrow.videoHeight, Math.round(184 / PIP_ASPECT));
  assert.equal(narrow.height, PIP_BAR_HEIGHT + narrow.videoHeight);

  const phone = pipDimensions(390);
  assert.equal(phone.width, Math.round(390 * 0.54));
  assert.equal(phone.height, PIP_BAR_HEIGHT + Math.round(phone.width / PIP_ASPECT));

  const tablet = pipDimensions(900);
  assert.equal(tablet.width, 236);
});

test("pipBounds keeps the floating window clear of the top bar and bottom tab bar", () => {
  const size = pipDimensions(390);
  const insets = { top: 44, bottom: 34, left: 0, right: 0 };
  const bounds = pipBounds({ width: 390, height: 844 }, insets, size);
  assert.equal(bounds.minX, PIP_MARGIN);
  assert.equal(bounds.maxX, 390 - PIP_MARGIN - size.width);
  assert.equal(bounds.minY, 44 + PIP_TOP_CLEARANCE);
  assert.equal(bounds.maxY, 844 - 34 - PIP_BOTTOM_CLEARANCE - size.height);
});

test("pipCornerPosition and clampPipPosition keep coordinates inside safe bounds", () => {
  const bounds = { minX: 12, maxX: 168, minY: 100, maxY: 580 };
  assert.deepEqual(pipCornerPosition("top-left", bounds), { x: 12, y: 100 });
  assert.deepEqual(pipCornerPosition("top-right", bounds), { x: 168, y: 100 });
  assert.deepEqual(pipCornerPosition("bottom-left", bounds), { x: 12, y: 580 });
  assert.deepEqual(pipCornerPosition("bottom-right", bounds), { x: 168, y: 580 });

  assert.deepEqual(clampPipPosition({ x: -50, y: 999 }, bounds), { x: 12, y: 580 });
  assert.deepEqual(clampPipPosition({ x: 90, y: 300 }, bounds), { x: 90, y: 300 });
});

test("nearestPipCorner snaps by position and flick momentum", () => {
  const bounds = { minX: 12, maxX: 168, minY: 100, maxY: 580 };
  assert.equal(nearestPipCorner({ x: 20, y: 120 }, { vx: 0, vy: 0 }, bounds), "top-left");
  assert.equal(nearestPipCorner({ x: 160, y: 550 }, { vx: 0, vy: 0 }, bounds), "bottom-right");
  // A brisk flick upward from bottom-right sends the card into top-right.
  assert.equal(nearestPipCorner({ x: 150, y: 400 }, { vx: 0, vy: -1200 }, bounds), "top-right");
  // A brisk flick left from top-right sends it into top-left.
  assert.equal(nearestPipCorner({ x: 120, y: 120 }, { vx: -900, vy: 0 }, bounds), "top-left");
});

test("YouTube embed URL and HTML carry a valid HTTPS origin and inline playback flags", () => {
  const origin = normalizeOrigin("https://church.example.org/dashboard");
  assert.equal(origin, "https://church.example.org");
  assert.match(normalizeOrigin("not-a-url"), /^https:\/\//);

  const url = youtubeEmbedUrl("dQw4w9WgXcQ", origin);
  assert.match(url, /^https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ\?/);
  assert.match(url, /autoplay=1/);
  assert.match(url, /playsinline=1/);
  assert.match(url, /enablejsapi=1/);
  assert.match(url, /origin=https%3A%2F%2Fchurch\.example\.org/);

  const html = youtubeEmbedHtml("dQw4w9WgXcQ", origin);
  assert.match(html, /referrerpolicy="strict-origin-when-cross-origin"/);
  assert.match(html, /allowfullscreen/);
  assert.match(html, /youtube\.com\/embed\/dQw4w9WgXcQ/);
});

test("isAllowedEmbedUrl permits YouTube media hosts and church origin while blocking arbitrary sites", () => {
  const origin = "https://upcz.example.org";
  assert.equal(isAllowedEmbedUrl("https://www.youtube.com/embed/abc", origin), true);
  assert.equal(isAllowedEmbedUrl("https://rr1---sn.googlevideo.com/videoplayback", origin), true);
  assert.equal(isAllowedEmbedUrl("https://upcz.example.org/", origin), true);
  assert.equal(isAllowedEmbedUrl("about:blank", origin), true);
  assert.equal(isAllowedEmbedUrl("https://evil.example.net/phish", origin), false);
  assert.equal(isAllowedEmbedUrl("javascript:alert(1)", origin), false);
});

test("videoPlayerStep manages open, minimize, expand, corner and close cleanly", () => {
  let state = initialVideoPlayerState();
  assert.equal(state.mode, "closed");
  assert.equal(state.corner, "bottom-right");

  // Ignore minimize/expand when closed or open with empty videoId.
  assert.deepEqual(videoPlayerStep(state, { type: "minimize" }), state);
  assert.deepEqual(videoPlayerStep(state, { type: "open", video: { videoId: "   ", title: "Empty" } }), state);

  state = videoPlayerStep(state, {
    type: "open",
    video: { videoId: "live123", title: "Sunday Worship", isLive: true, referenceVerse: "Psalm 23" },
  });
  assert.equal(state.mode, "expanded");
  assert.equal(state.video?.videoId, "live123");
  assert.equal(state.video?.isLive, true);

  state = videoPlayerStep(state, { type: "minimize" });
  assert.equal(state.mode, "pip");
  assert.equal(state.video?.videoId, "live123");

  state = videoPlayerStep(state, { type: "corner", corner: "top-left" });
  assert.equal(state.corner, "top-left");

  state = videoPlayerStep(state, { type: "expand" });
  assert.equal(state.mode, "expanded");
  assert.equal(state.corner, "top-left");

  state = videoPlayerStep(state, { type: "close" });
  assert.equal(state.mode, "closed");
  assert.equal(state.video, null);
  // Corner preference persists for the next video in the session.
  assert.equal(state.corner, "top-left");
});
