import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SLOW_UPLOAD_MS, formatBytes, formatFileChoice, uploadStatusText } from "../Utilities/uploadProgress.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("formatBytes and formatFileChoice describe chosen files clearly", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(150 * 1024), "150 KB");
  assert.equal(formatBytes(Math.round(3.2 * 1024 * 1024)), "3.2 MB");
  assert.equal(
    formatFileChoice({ name: "harvest.jpg", size: Math.round(3.2 * 1024 * 1024) }),
    "harvest.jpg, 3.2 MB",
  );
  assert.equal(formatFileChoice([]), "");
  assert.equal(
    formatFileChoice([
      { name: "a.docx", size: 120 * 1024 },
      { name: "b.pdf", size: Math.round(1.5 * 1024 * 1024) },
    ]),
    "a.docx, 120 KB; b.pdf, 1.5 MB",
  );
});

test("uploadStatusText uses the exact staged messages and 20 second threshold", () => {
  assert.equal(SLOW_UPLOAD_MS, 20000);
  assert.equal(uploadStatusText("resizing"), "Making the photo smaller");
  assert.equal(
    uploadStatusText("sending", { bytes: Math.round(2.1 * 1024 * 1024) }),
    "Sending the file (2.1 MB). On a slow connection this can take a minute.",
  );
  assert.equal(
    uploadStatusText("still_sending"),
    "Still sending. Please keep this page open.",
  );
  assert.equal(uploadStatusText(null), "");
});

test("all four upload components use the shared upload stage helper and disable inputs while busy", () => {
  const files = [
    "components/DashboardComponents/media-upload.js",
    "components/DashboardComponents/sermon-upload.js",
    "components/DashboardComponents/image-field.js",
    "components/DashboardComponents/item-photos.js",
  ];
  for (const file of files) {
    const src = read(file);
    assert.match(src, /useUploadStage/, `${file} should use useUploadStage`);
    assert.match(src, /formatFileChoice/, `${file} should show chosen file name and size`);
    assert.match(src, /role="status"/, `${file} should have role="status"`);
    assert.match(src, /disabled=\{/, `${file} should disable inputs while busy`);
  }
});
