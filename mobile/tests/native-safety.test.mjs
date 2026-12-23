// Guards against what closed the app on phones in T25 (docs/tasks/T26-app-on-the-phone.md):
// a blur view drawing a page that contained the blur view made Android's renderer recurse until
// the app crashed. Blur is gone from the app; this keeps it from coming back unnoticed.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(tsx?|jsx?|mjs)$/.test(name) ? [path] : [];
  });
}

test("the app has no blur views", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(pkg.dependencies["expo-blur"], undefined, "expo-blur is back in package.json");
  for (const file of sources(join(root, "src"))) {
    const text = readFileSync(file, "utf8");
    assert.ok(!/BlurView|BlurTargetView|expo-blur/.test(text), `${file} uses a blur view`);
  }
});

test("the opening plays on every launch", () => {
  const layout = readFileSync(join(root, "src/app/_layout.tsx"), "utf8");
  assert.match(layout, /<Opening\b/);
  assert.doesNotMatch(layout, /seenOpening/);
});

test("GWP-ASan stays off, so Android 14 cannot kill the app at random", async () => {
  const { default: config } = await import(join(root, "app.config.js"));
  const plugins = (config.expo ?? config).plugins;
  assert.ok(plugins.includes("./plugins/withNoGwpAsan.js"), "the GWP-ASan plugin is not in app.config.js");
  const fake = { modResults: { manifest: { application: [{ $: {} }] } } };
  const { default: withNoGwpAsan } = await import(join(root, "plugins/withNoGwpAsan.js"));
  const out = withNoGwpAsan({ mods: {} });
  const mod = out.mods.android.manifest;
  const result = await mod({ ...out, ...fake, modRequest: {}, modRawConfig: {} });
  assert.equal(result.modResults.manifest.application[0].$["android:gwpAsanMode"], "never");
});

test("the hymnbook list is virtualized with FlatList so 462 hymns never freeze Android", () => {
  const screen = readFileSync(join(root, "src/app/hymnbook/[collection].tsx"), "utf8");
  assert.match(screen, /FlatList\b/);
  assert.doesNotMatch(screen, /rows\.map\(/);
});
