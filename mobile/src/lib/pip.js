// In-app video player and floating Picture-in-Picture logic: geometry, corner snapping,
// YouTube embed construction and player state transitions. Kept pure so Node tests can verify it.

export const PIP_ASPECT = 16 / 9;
export const PIP_BAR_HEIGHT = 32;
export const PIP_MARGIN = 12;
export const PIP_TOP_CLEARANCE = 56;
export const PIP_BOTTOM_CLEARANCE = 80;
export const PIP_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

const DEFAULT_ORIGIN = "https://uniting-presbyterian-church-of-zamb-navy.vercel.app";

const ALLOWED_EMBED_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
  "googlevideo.com",
  "ytimg.com",
  "i.ytimg.com",
  "s.ytimg.com",
  "google.com",
  "www.google.com",
  "accounts.google.com",
  "gstatic.com",
  "fonts.gstatic.com",
]);

export function normalizeOrigin(site) {
  try {
    const u = new URL(String(site || DEFAULT_ORIGIN));
    if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
  } catch {}
  return DEFAULT_ORIGIN;
}

export function pipDimensions(viewportWidth) {
  const w = Number(viewportWidth) || 360;
  const width = Math.round(Math.max(184, Math.min(236, w * 0.54)));
  const videoHeight = Math.round(width / PIP_ASPECT);
  return {
    width,
    videoHeight,
    height: PIP_BAR_HEIGHT + videoHeight,
  };
}

export function pipBounds(viewport, insets, size) {
  const vw = Math.max(0, Number(viewport?.width) || 360);
  const vh = Math.max(0, Number(viewport?.height) || 720);
  const left = Math.max(0, Number(insets?.left) || 0);
  const right = Math.max(0, Number(insets?.right) || 0);
  const top = Math.max(0, Number(insets?.top) || 0);
  const bottom = Math.max(0, Number(insets?.bottom) || 0);
  const card = size ?? pipDimensions(vw);

  const minX = left + PIP_MARGIN;
  const maxX = Math.max(minX, vw - right - PIP_MARGIN - card.width);
  const minY = top + PIP_TOP_CLEARANCE;
  const maxY = Math.max(minY, vh - bottom - PIP_BOTTOM_CLEARANCE - card.height);
  return { minX, maxX, minY, maxY };
}

export function pipCornerPosition(corner, bounds) {
  const isLeft = corner === "top-left" || corner === "bottom-left";
  const isTop = corner === "top-left" || corner === "top-right";
  return {
    x: isLeft ? bounds.minX : bounds.maxX,
    y: isTop ? bounds.minY : bounds.maxY,
  };
}

export function clampPipPosition(point, bounds) {
  const x = Math.max(bounds.minX, Math.min(bounds.maxX, Number(point?.x) || 0));
  const y = Math.max(bounds.minY, Math.min(bounds.maxY, Number(point?.y) || 0));
  return { x, y };
}

export function nearestPipCorner(point, velocity, bounds) {
  const vx = Number(velocity?.vx) || 0;
  const vy = Number(velocity?.vy) || 0;
  // Project slightly along flick momentum so tossing the window into another corner feels natural.
  const px = (Number(point?.x) || 0) + vx * 0.14;
  const py = (Number(point?.y) || 0) + vy * 0.14;
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midY = (bounds.minY + bounds.maxY) / 2;
  const horiz = px < midX ? "left" : "right";
  const vert = py < midY ? "top" : "bottom";
  return `${vert}-${horiz}`;
}

export function youtubeEmbedUrl(videoId, origin) {
  const id = String(videoId ?? "").trim();
  const safeOrigin = normalizeOrigin(origin);
  const params = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    rel: "0",
    modestbranding: "1",
    enablejsapi: "1",
    controls: "1",
    origin: safeOrigin,
  });
  return `https://www.youtube.com/embed/${encodeURIComponent(id)}?${params.toString()}`;
}

export function youtubeEmbedHtml(videoId, origin) {
  const src = youtubeEmbedUrl(videoId, origin)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;");
  return [
    "<!DOCTYPE html>",
    '<html lang="en"><head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">',
    "<style>",
    "html,body{margin:0;padding:0;width:100%;height:100%;background:#080A18;overflow:hidden;}",
    "iframe{position:fixed;inset:0;width:100%;height:100%;border:0;background:#080A18;}",
    "</style></head><body>",
    `<iframe src="${src}" title="UPCZ video" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`,
    "</body></html>",
  ].join("");
}

export function isAllowedEmbedUrl(rawUrl, origin) {
  const text = String(rawUrl ?? "").trim();
  if (!text || text === "about:blank" || text.startsWith("data:")) return true;
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    const originHost = new URL(normalizeOrigin(origin)).hostname.toLowerCase();
    if (host === originHost) return true;
    if (ALLOWED_EMBED_HOSTS.has(host)) return true;
    for (const allowed of ALLOWED_EMBED_HOSTS) {
      if (host.endsWith(`.${allowed}`)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function initialVideoPlayerState() {
  return { video: null, mode: "closed", corner: "bottom-right" };
}

export function videoPlayerStep(state, action) {
  const current = state ?? initialVideoPlayerState();
  switch (action?.type) {
    case "open": {
      const videoId = String(action.video?.videoId ?? "").trim();
      if (!videoId) return current;
      return {
        ...current,
        video: {
          videoId,
          title: String(action.video?.title ?? "").trim(),
          isLive: Boolean(action.video?.isLive),
          ministerName: action.video?.ministerName ? String(action.video.ministerName) : undefined,
          referenceVerse: action.video?.referenceVerse ? String(action.video.referenceVerse) : undefined,
          sermonId: action.video?.sermonId != null ? String(action.video.sermonId) : undefined,
        },
        mode: "expanded",
      };
    }
    case "minimize":
      if (!current.video) return current;
      return { ...current, mode: "pip" };
    case "expand":
      if (!current.video) return current;
      return { ...current, mode: "expanded" };
    case "corner":
      if (!PIP_CORNERS.includes(action.corner)) return current;
      return { ...current, corner: action.corner };
    case "close":
      return { ...current, video: null, mode: "closed" };
    default:
      return current;
  }
}
