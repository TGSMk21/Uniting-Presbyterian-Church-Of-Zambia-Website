// Delete my information confirms inside a Sheet instead of tap-twice arming (T12, C7 / U-64).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Settings opens a confirmation Sheet and only runs onDeleteMyInfo from the sheet's Delete button", () => {
  const pages = readFileSync(new URL("../src/screens/Pages.jsx", import.meta.url), "utf8");
  const settingsStart = pages.indexOf("export function SettingsPage");
  assert.ok(settingsStart !== -1, "SettingsPage missing");
  const settingsSrc = pages.slice(settingsStart);

  // Old tap-twice arming is gone.
  assert.doesNotMatch(settingsSrc, /danger-armed/);
  assert.doesNotMatch(settingsSrc, /Tap again to erase/);

  // Only one call site of onDeleteMyInfo exists in SettingsPage, and it lives inside the Sheet's Delete button.
  const calls = settingsSrc.match(/onDeleteMyInfo\s*\(/g) ?? [];
  assert.equal(calls.length, 1, "onDeleteMyInfo should only be invoked once (from the Sheet's Delete button)");

  const sheetIdx = settingsSrc.indexOf("<Sheet");
  const callIdx = settingsSrc.indexOf("onDeleteMyInfo(");
  assert.ok(sheetIdx !== -1 && callIdx > sheetIdx, "onDeleteMyInfo must only be called inside the confirmation Sheet");

  assert.match(settingsSrc, /title="Delete everything on this phone\?"/);
  assert.match(settingsSrc, /Keep my information/);
  assert.match(settingsSrc, /className="button button-danger"[\s\S]*?onDeleteMyInfo\(\)[\s\S]*?>\s*Delete\s*</);
});

test("FirstRun shows a Notice when arriving after data deletion", () => {
  const firstRun = readFileSync(new URL("../src/screens/FirstRun.jsx", import.meta.url), "utf8");
  assert.match(firstRun, /Notice/);
  assert.match(firstRun, /Your information has been removed from this phone\./);
});
