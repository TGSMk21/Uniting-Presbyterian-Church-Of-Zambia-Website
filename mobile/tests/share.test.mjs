import { test } from "node:test";
import assert from "node:assert/strict";
import { shareText } from "../src/lib/share.js";

test("native share returns 'shared' on success and passes title, text and dialogTitle", async () => {
  let received = null;
  const plugin = {
    share: async (opts) => { received = opts; },
  };
  const result = await shareText({ title: "Psalm 23", text: "The Lord is my shepherd." }, { native: true, plugin });
  assert.equal(result, "shared");
  assert.deepEqual(received, { title: "Psalm 23", text: "The Lord is my shepherd.", dialogTitle: "Share" });
});

test("native share returns 'cancelled' when user cancels", async () => {
  const plugin = {
    share: async () => { throw new Error("Share canceled"); },
  };
  const result = await shareText({ title: "T", text: "B" }, { native: true, plugin });
  assert.equal(result, "cancelled");
});

test("native share returns 'failed' on other errors", async () => {
  const plugin = {
    share: async () => { throw new Error("No activity found"); },
  };
  const result = await shareText({ title: "T", text: "B" }, { native: true, plugin });
  assert.equal(result, "failed");
});

test("non-native share with no navigator returns 'failed'", async () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: undefined, configurable: true, writable: true });
  try {
    const result = await shareText({ title: "T", text: "B" }, { native: false });
    assert.equal(result, "failed");
  } finally {
    if (desc) Object.defineProperty(globalThis, "navigator", desc);
    else delete globalThis.navigator;
  }
});
