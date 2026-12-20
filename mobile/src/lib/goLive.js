// The Go live screen's words and rules (docs/design/STAFF-APP.md, T31). The server does the
// talking to YouTube (staff/<branch>/live/...); the phone sends the picture and sound.
import { QUALITIES, clock } from "./live.js";

export const TITLE_MAX = 100;
const ZAMBIA_MS = 2 * 60 * 60 * 1000; // Zambia is UTC+2 all year.
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "Sunday service, 20 December", for today in Zambia.
export function serviceTitle(now = new Date()) {
  const z = new Date(now.getTime() + ZAMBIA_MS);
  return `${DAYS[z.getUTCDay()]} service, ${z.getUTCDate()} ${MONTHS[z.getUTCMonth()]}`;
}

// The same checks as the server, so the person hears at once.
export function titleProblem(title) {
  const clean = String(title ?? "").split(/\s+/).filter(Boolean).join(" ");
  if (!clean) return "Please give the service a title.";
  if (clean.length > TITLE_MAX) return `Please keep the title to ${TITLE_MAX} characters.`;
  if (/[<>]/.test(clean)) return "YouTube doesn't allow < or > in a title.";
  return null;
}

export const WHO_CAN_WATCH = [
  { key: "public", label: "Anyone", detail: "Anyone can find and watch it on YouTube." },
  { key: "unlisted", label: "Only with the link", detail: "Only people you send the link to can watch it." },
];

export function whoCanWatchDetail(privacy, destination = "youtube") {
  if (privacy === "unlisted") {
    if (destination === "facebook") return "Only people who manage the Facebook page can see it while testing.";
    if (destination === "both") return "Unlisted on YouTube, and visible only to page admins on Facebook.";
    return "Only people you send the link to can watch it.";
  }
  if (destination === "facebook") return "Anyone can find and watch it on the branch's Facebook page.";
  if (destination === "both") return "Anyone can watch it on YouTube and on the branch's Facebook page.";
  return "Anyone can find and watch it on YouTube.";
}

export function destinationChoices(status) {
  const ytReady = Boolean(status?.set_up && status?.connected);
  const fbReady = Boolean(status?.facebook?.set_up && status?.facebook?.connected);
  const relayReady = Boolean(status?.relay?.set_up);
  const options = [];
  if (ytReady) options.push({ key: "youtube", label: "YouTube" });
  if (fbReady) options.push({ key: "facebook", label: "Facebook" });
  if (ytReady && fbReady && relayReady) options.push({ key: "both", label: "Both" });

  const defaultKey = ytReady && fbReady && relayReady
    ? "both"
    : ytReady
      ? "youtube"
      : fbReady
        ? "facebook"
        : "youtube";

  const ytName = status?.channel_title || "";
  const fbName = status?.facebook?.page_name || "";

  const footer = (selected) => {
    if (selected === "facebook") {
      return fbName ? `On Facebook: ${fbName}` : "On the branch's Facebook page.";
    }
    if (selected === "both") {
      if (ytName && fbName) return `On YouTube (${ytName}) and Facebook (${fbName}) at the same time.`;
      return "On YouTube and Facebook at the same time.";
    }
    return ytName ? `On YouTube: ${ytName}` : "On the branch's YouTube channel.";
  };

  const note = ytReady && fbReady && !relayReady
    ? "To stream to YouTube and Facebook at the same time, the church's relay server needs to be set up first. You can still go live on either one on its own."
    : null;

  return { options, defaultKey, ready: options.length > 0, ytReady, fbReady, relayReady, note, footer };
}

export const CAMERAS = [
  { key: "back", label: "Back camera" },
  { key: "front", label: "Front camera" },
];

// About how much data an hour of streaming uses, in GB, to one decimal place.
export function gigabytesPerHour(key) {
  const q = QUALITIES[key] ?? QUALITIES.clear;
  return Math.round(((q.videoBitrate + q.audioBitrate) * 3600) / 8 / 1e9 * 10) / 10;
}

export function qualityChoices() {
  return [
    { key: "standard", label: "Standard", detail: `480p, about ${gigabytesPerHour("standard")} GB an hour. For a weak signal.` },
    { key: "clear", label: "Clear", detail: `720p, about ${gigabytesPerHour("clear")} GB an hour.` },
  ];
}

// expo-network's state: on mobile data, warn before going live.
export function dataWarning(network, quality) {
  if (network?.type !== "CELLULAR") return null;
  return `This phone is on mobile data. A service uses about ${gigabytesPerHour(quality)} GB an hour, `
    + "so use wifi if the church has it, or check the phone has enough data.";
}

export const livePaths = {
  status: (branch) => `/staff/${encodeURIComponent(branch)}/live/`,
  start: (branch) => `/staff/${encodeURIComponent(branch)}/live/start/`,
  detail: (branch, id) => `/staff/${encodeURIComponent(branch)}/live/${Number(id)}/`,
  resume: (branch, id) => `/staff/${encodeURIComponent(branch)}/live/${Number(id)}/resume/`,
  end: (branch, id) => `/staff/${encodeURIComponent(branch)}/live/${Number(id)}/end/`,
};

const OFFLINE = "You're offline. Check the phone's wifi or mobile data, then try again.";
const SIGNED_OUT = "Your staff sign-in has ended. Sign in again on the You page.";
const NOT_ALLOWED = "Only the branch's minister and the people they name for its media team can go live.";
const SERVER_DOWN = "UPCZ's server didn't answer. Please try again in a moment.";

// Why the server said no: { message, code }. The server's own words where it gave them.
export function liveProblem(status, data) {
  if (status === 0) return { message: OFFLINE, code: "offline" };
  if (status === 401) return { message: SIGNED_OUT, code: "signed_out" };
  const code = typeof data?.code === "string" ? data.code : "";
  const detail = typeof data?.detail === "string" ? data.detail : "";
  if (status === 400 && data && typeof data === "object") {
    const first = Object.values(data).flat().find((value) => typeof value === "string");
    return { message: first || "Please check the title.", code: "invalid" };
  }
  if (status === 403) return { message: detail || NOT_ALLOWED, code: code || "not_allowed" };
  if (detail) return { message: detail, code };
  return { message: SERVER_DOWN, code: code || "server" };
}

// "Started by Grace Banda at 09:04" (Zambia time).
export function startedWords(current) {
  if (!current) return "";
  const when = Date.parse(current.started_at);
  const z = Number.isNaN(when) ? null : new Date(when + ZAMBIA_MS);
  const at = z ? ` at ${String(z.getUTCHours()).padStart(2, "0")}:${String(z.getUTCMinutes()).padStart(2, "0")}` : "";
  return `Started by ${current.yours ? "you" : current.started_by || "someone"}${at}`;
}

// What YouTube shows, from the server's { stage, health }, while the phone is sending.
export function youtubeWords(youtube) {
  if (!youtube) return "";
  if (youtube.stage === "ended") return "YouTube says this service has ended.";
  if (youtube.stage === "waiting" || youtube.stage === "starting") return "YouTube is getting ready to show it. This can take a minute.";
  if (youtube.health === "bad") return "On YouTube. The connection is weak, so viewers may see it pause.";
  if (youtube.health === "noData") return "On YouTube, but YouTube isn't receiving the picture just now.";
  return "On YouTube now.";
}

// Combined status line for YouTube, Facebook, or both while streaming.
export function liveStatusWords(youtube, facebook) {
  if (youtube && !facebook) return youtubeWords(youtube);
  if (facebook && !youtube) {
    if (facebook.stage === "ended") return "Facebook says this service has ended.";
    if (facebook.stage === "live") return "On Facebook now.";
    return "Facebook is getting ready to show it. This can take a minute.";
  }
  if (!youtube && !facebook) return "";
  if (youtube.stage === "ended" && facebook.stage === "ended") {
    return "YouTube and Facebook say this service has ended.";
  }
  if (youtube.stage === "live" && facebook.stage === "live") {
    if (youtube.health === "bad") return "On YouTube and Facebook. The connection is weak, so viewers may see it pause.";
    if (youtube.health === "noData") return "Connected, but the picture isn't arriving just now.";
    return "On YouTube and Facebook now.";
  }
  if (youtube.stage === "live") {
    return facebook.stage === "ended"
      ? "On YouTube now. Facebook has ended."
      : "On YouTube now. Facebook is still getting ready.";
  }
  if (facebook.stage === "live") {
    return youtube.stage === "ended"
      ? "On Facebook now. YouTube has ended."
      : "On Facebook now. YouTube is still getting ready.";
  }
  return "YouTube and Facebook are getting ready to show it. This can take a minute.";
}

export function endedSummary(broadcast, endProblem) {
  const dest = broadcast?.destination || "youtube";
  if (endProblem) {
    if (dest === "facebook") return "The phone has stopped sending, but Facebook still shows the service as live.";
    if (dest === "both") return "The phone has stopped sending, but YouTube or Facebook may still show the service as live.";
    return "The phone has stopped sending, but YouTube still shows the service as live.";
  }
  if (dest === "facebook") return "The live service has ended. Facebook saves the video on the branch's page.";
  if (dest === "both") return "The live service has ended. YouTube finishes the recording for Sermons, and Facebook saves it on the branch's page.";
  return "The live service has ended. YouTube finishes the recording, then it appears in Sermons by itself.";
}

// For the live mark: "LIVE 1:02:05".
export function liveMark(state, now) {
  return state.phase === "live" ? `LIVE ${clock(now - state.liveSince)}` : "";
}
