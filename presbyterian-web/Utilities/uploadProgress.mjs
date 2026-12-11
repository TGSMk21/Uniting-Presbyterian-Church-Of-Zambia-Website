// Shared staged upload wording and file-size formatting (T15, U-45).

export const SLOW_UPLOAD_MS = 20000;

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${Math.max(0, Math.round(n))} B`;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatFileChoice(files) {
  if (!files) return "";
  const list = typeof files.length === "number" ? Array.from(files) : [files];
  return list
    .filter((file) => file && file.name)
    .map((file) => `${file.name}, ${formatBytes(file.size)}`)
    .join("; ");
}

export function uploadStatusText(stage, { bytes = 0 } = {}) {
  if (stage === "resizing") return "Making the photo smaller";
  if (stage === "sending") {
    const size = bytes > 0 ? ` (${formatBytes(bytes)})` : "";
    return `Sending the file${size}. On a slow connection this can take a minute.`;
  }
  if (stage === "still_sending") return "Still sending. Please keep this page open.";
  return "";
}
