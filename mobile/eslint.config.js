// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist-web/*", "android/*", "tests/*"] },
  // Apostrophes and quotes in <Text> are plain text on a phone; the rule is for HTML.
  { rules: { "react/no-unescaped-entities": "off" } },
]);
