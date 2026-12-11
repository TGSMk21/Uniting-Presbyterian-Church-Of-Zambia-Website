// Motion tokens: zero bounce on tab and sheet open, upward flick spring, opacity-only tab fade (T14, Part A4).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SPRING_SHEET, SPRING_SHEET_FLICK, SPRING_TAB, TAB_ENTER, TAB_ENTER_TRANSITION,
} from "../src/lib/motion.js";

test("SPRING_TAB and SPRING_SHEET have zero bounce, and SPRING_SHEET_FLICK keeps 0.1 bounce", () => {
  assert.deepEqual(SPRING_TAB, { type: "spring", bounce: 0, duration: 0.28 });
  assert.deepEqual(SPRING_SHEET, { type: "spring", bounce: 0, duration: 0.36 });
  assert.deepEqual(SPRING_SHEET_FLICK, { type: "spring", bounce: 0.1, duration: 0.36 });
});

test("tab change is opacity-only over 140 ms with no vertical shift", () => {
  assert.deepEqual(TAB_ENTER, { initial: { opacity: 0 }, animate: { opacity: 1 } });
  assert.equal(TAB_ENTER_TRANSITION.duration, 0.14);
});
