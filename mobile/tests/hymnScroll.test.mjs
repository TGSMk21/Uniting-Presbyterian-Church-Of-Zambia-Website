import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PACE,
  SCROLL_PACES,
  activeStanzaIndex,
  clampPace,
  nextScrollOffset,
  pixelsPerSecond,
  stanzaScrollTarget,
} from "../src/lib/hymnScroll.js";

test("pace index clamps cleanly and speeds increase monotonically", () => {
  assert.equal(clampPace(-5), 0);
  assert.equal(clampPace(99), SCROLL_PACES.length - 1);
  assert.equal(clampPace("bad"), DEFAULT_PACE);
  for (let i = 1; i < SCROLL_PACES.length; i++) {
    assert.ok(SCROLL_PACES[i].pxPerSec > SCROLL_PACES[i - 1].pxPerSec);
  }
  assert.ok(pixelsPerSecond(DEFAULT_PACE, 1.3) > pixelsPerSecond(DEFAULT_PACE, 1));
});

test("nextScrollOffset advances smoothly, clamps large frame gaps, and stops at the bottom", () => {
  const step = nextScrollOffset({ y: 100, maxY: 500, dtMs: 50, pxPerSec: 40 });
  assert.equal(step.reachedEnd, false);
  assert.equal(step.y, 102);

  // Huge frame gap (e.g. app returning from background) is clamped to 64ms.
  const clamped = nextScrollOffset({ y: 0, maxY: 500, dtMs: 5000, pxPerSec: 100 });
  assert.equal(clamped.reachedEnd, false);
  assert.ok(Math.abs(clamped.y - 6.4) < 0.001);

  const end = nextScrollOffset({ y: 499, maxY: 500, dtMs: 50, pxPerSec: 40 });
  assert.deepEqual(end, { y: 500, reachedEnd: true });
});

test("activeStanzaIndex highlights the stanza in the focal zone and falls back to nearest", () => {
  const stanzas = [
    { y: 120, height: 140 }, // 120..260
    { y: 280, height: 120 }, // 280..400
    { y: 420, height: 140 }, // 420..560
  ];
  assert.equal(activeStanzaIndex([], 200), -1);
  assert.equal(activeStanzaIndex(stanzas, 50), 0);
  assert.equal(activeStanzaIndex(stanzas, 200), 0);
  assert.equal(activeStanzaIndex(stanzas, 320), 1);
  assert.equal(activeStanzaIndex(stanzas, 415), 2); // closer to stanza 2 (420) than stanza 1 (400)
  assert.equal(activeStanzaIndex(stanzas, 800), 2);
});

test("stanzaScrollTarget places a tapped stanza near the upper-middle reading zone", () => {
  assert.equal(stanzaScrollTarget({ y: 500, height: 120 }, 800, 1000), 276);
  assert.equal(stanzaScrollTarget({ y: 100, height: 120 }, 800, 1000), 0);
  assert.equal(stanzaScrollTarget({ y: 950, height: 120 }, 800, 600), 600);
});
