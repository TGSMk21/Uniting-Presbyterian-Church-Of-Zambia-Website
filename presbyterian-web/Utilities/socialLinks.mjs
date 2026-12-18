// The church's and each branch's Facebook, WhatsApp and YouTube addresses (docs/design/SOCIAL.md,
// T32). The API only keeps real addresses on those sites; these checks match it, so the website
// never links anywhere else even if something odd is saved.

export const SOCIAL_MAX = 300;

const FACEBOOK_HOSTS = new Set(["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.com", "www.fb.com"]);
const WHATSAPP_HOSTS = new Set(["whatsapp.com", "www.whatsapp.com"]);
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

export const SOCIAL_HELP = {
  facebook: "Please paste the whole address of the Facebook page, as it shows in the browser on facebook.com.",
  whatsapp: "Please paste the WhatsApp channel's link, or a group's invite link.",
  youtube: "Please paste the whole address of the YouTube channel, as it shows in the browser on youtube.com.",
};

export const SOCIAL_PLACEHOLDER = {
  facebook: "https://www.facebook.com/...",
  whatsapp: "https://whatsapp.com/channel/...",
  youtube: "https://www.youtube.com/@...",
};

// { host, parts } for a plain https address, or null.
function parts(value) {
  const text = String(value ?? "").trim();
  if (!text || text.length > SOCIAL_MAX || /\s/.test(text)) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  return { host: url.hostname.toLowerCase(), parts: url.pathname.split("/").filter(Boolean) };
}

const CHECKS = {
  facebook: (p) => FACEBOOK_HOSTS.has(p.host) && p.parts.length > 0,
  whatsapp: (p) =>
    (WHATSAPP_HOSTS.has(p.host) && p.parts.length >= 2 && p.parts[0] === "channel") ||
    (p.host === "chat.whatsapp.com" && p.parts.length === 1),
  youtube: (p) => YOUTUBE_HOSTS.has(p.host) && p.parts.length > 0,
};

// True for an address of that kind ("facebook", "whatsapp" or "youtube").
export function isSocialLink(kind, value) {
  const parsed = parts(value);
  return Boolean(parsed && CHECKS[kind]?.(parsed));
}

// What's wrong with a typed address, or null. Empty is fine: the link is optional.
export function socialLinkProblem(kind, value) {
  if (!String(value ?? "").trim()) return null;
  return isSocialLink(kind, value) ? null : SOCIAL_HELP[kind];
}

// A branch's channel, from the ID the YouTube sync uses.
export function youtubeChannelLink(channelId) {
  const id = String(channelId ?? "").trim();
  return /^UC[\w-]{10,}$/.test(id) ? `https://www.youtube.com/channel/${id}` : "";
}

const LABELS = { facebook: "Facebook", whatsapp: "WhatsApp", youtube: "YouTube" };

// The links to show, in a fixed order, leaving out any that are empty or not real.
export function socialLinks({ facebook, whatsapp, youtube } = {}) {
  return Object.entries({ facebook, whatsapp, youtube })
    .filter(([kind, href]) => isSocialLink(kind, href))
    .map(([kind, href]) => ({ kind, label: LABELS[kind], href: String(href).trim() }));
}

// A branch's own links, as the public branch API gives them.
export function branchSocialLinks(branch) {
  return socialLinks({
    facebook: branch?.facebook_url,
    whatsapp: branch?.whatsapp_url,
    youtube: youtubeChannelLink(branch?.youtube_channel_id),
  });
}
