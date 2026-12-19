// Giving with Mobile Money (docs/design/GIVING.md, "The app"). Everything here is
// plain logic so it can be tested; the screen is src/screens/Give.jsx.
//
// The app never works out what is charged: the church's server sets the fee and
// starts the payment with Lipila. The app sends the branch, the kind of gift, the
// amount, the payer's number, an optional name and a random key. The key makes a
// repeated request safe: the server returns the gift that key already started.
import { API_BASE } from "./api.js";
import { formatDate, msg, t } from "./i18n/index.js";
import { readJSON, writeJSON } from "./storage.js";

export const GIVING_KEYS = {
  number: "upcz.givingNumber",
  pending: "upcz.givingPending",
  history: "upcz.givingHistory",
};

export const HISTORY_LIMIT = 200;
export const QUICK_AMOUNTS = [20, 50, 100, 200];
export const MIN_AMOUNT = 1;
export const MAX_AMOUNT = 10000;

export const KINDS = [
  { value: "tithe", label: msg("Tithe") },
  { value: "offering", label: msg("Offering") },
  { value: "project", label: msg("A project") },
];

// Statuses that won't change again (no_answer can still turn into received).
export const FINAL = new Set(["received", "failed", "held", "void"]);
// Statuses that may still change on the church's server (held can be released by a treasurer).
const REFRESHABLE = new Set(["pending", "no_answer", "held"]);

const STATUS_META = {
  received: { label: msg("Received"), tone: "success" },
  pending: { label: msg("Waiting"), tone: "tint" },
  no_answer: { label: msg("Waiting"), tone: "tint" },
  held: { label: msg("Being checked"), tone: "tint" },
  void: { label: msg("Cancelled"), tone: "ink2" },
  failed: { label: msg("Not completed"), tone: "red" },
};

export function giftStatusMeta(status) {
  const meta = STATUS_META[status] ?? { label: msg("Waiting"), tone: "ink2" };
  return { label: t(meta.label), tone: meta.tone };
}

// Zambian Mobile Money numbers: 260, then 9, 7 or 5, then the network's digit.
const NETWORKS = { 7: "Airtel Money", 6: "MTN MoMo", 5: "Zamtel Kwacha" };

export function normalisePhone(raw) {
  let digits = String(raw ?? "").replace(/[\s()+-]/g, "");
  if (!/^\d+$/.test(digits)) return "";
  if (digits.startsWith("0") && digits.length === 10) digits = `260${digits.slice(1)}`;
  else if (digits.length === 9) digits = `260${digits}`;
  return /^260[579]\d{8}$/.test(digits) ? digits : "";
}

export function networkFor(phone) {
  const number = normalisePhone(phone);
  return number ? NETWORKS[number[4]] ?? "" : "";
}

// Lipila names networks like "AirtelMoney". They read as the brand name.
const NETWORK_NAMES = {
  airtel: "Airtel Money", airtelmoney: "Airtel Money",
  mtn: "MTN MoMo", mtnmoney: "MTN MoMo", mtnmomo: "MTN MoMo",
  zamtel: "Zamtel Kwacha", zamtelkwacha: "Zamtel Kwacha", zamtelmoney: "Zamtel Kwacha",
};

export function networkName(network) {
  const key = String(network ?? "").replace(/[^a-z]/gi, "").toLowerCase();
  return NETWORK_NAMES[key] ?? String(network ?? "");
}

// 0971234567 → "097 123 4567", the way people write their numbers.
export function displayPhone(phone) {
  const number = normalisePhone(phone);
  if (!number) return String(phone ?? "");
  const local = `0${number.slice(3)}`;
  return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

// The amount as typed, or null when it isn't a kwacha amount the app accepts.
export function parseAmount(raw, { min = MIN_AMOUNT, max = MAX_AMOUNT } = {}) {
  const text = String(raw ?? "").trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return value.toFixed(2);
}

export function amountProblem(raw, limits = {}) {
  const { min = MIN_AMOUNT, max = MAX_AMOUNT } = limits;
  if (String(raw ?? "").trim() === "") return t("Choose or enter an amount.");
  if (parseAmount(raw, { min, max })) return "";
  return t("Enter an amount from {min} to {max}, such as 100 or 50.50.", { min: kwacha(min), max: kwacha(max) });
}

export function kwacha(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return `K${number.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// "Gift K100.00 + fee K2.50 = K102.50"; with no fee, just the gift.
export function totalLine({ amount, fee, total }) {
  if (!Number(fee)) return t("Gift {amount}, no fee", { amount: kwacha(amount) });
  return t("Gift {amount} + fee {fee} = {total}", { amount: kwacha(amount), fee: kwacha(fee), total: kwacha(total) });
}

export function newKey(crypto = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function giftLabel(gift) {
  if (gift?.giving_type === "project") return gift.project || t("Project");
  return t(KINDS.find((kind) => kind.value === gift?.giving_type)?.label ?? msg("Gift"));
}

// Lipila's own words for a failure are written for developers. These read plainly.
const REASONS = [
  [/cancel|declin|reject|abort/i, msg("The payment was cancelled on your phone. No money was taken.")],
  [/insufficient|not enough|low balance|balance/i, msg("There isn't enough money in your wallet. No money was taken.")],
  [/pin|authori[sz]/i, msg("The PIN wasn't accepted. No money was taken.")],
  [/time ?out|timed|expire|no response/i, msg("The prompt on your phone timed out. No money was taken.")],
  [/limit|exceed/i, msg("This payment is over your wallet's limit. No money was taken.")],
  [/not registered|invalid (msisdn|number|account)|unknown subscriber|not found/i,
    msg("This number isn't registered for Mobile Money. No money was taken.")],
];

export function failureReason(reason) {
  const text = String(reason ?? "");
  for (const [pattern, words] of REASONS) {
    if (pattern.test(text)) return t(words);
  }
  return t("The payment didn't go through. No money was taken.");
}

export function receiptText(gift) {
  const lines = [
    t("Thank you. {amount} received for {branch}, {kind}.", {
      amount: kwacha(gift.amount),
      branch: gift.branch?.name ?? t("your branch"),
      kind: giftLabel(gift).toLowerCase(),
    }),
    t("Reference: {reference}", { reference: gift.reference }),
  ];
  if (gift.transaction_id) {
    lines.push(t("{network} transaction: {id}", { network: networkName(gift.network) || "Mobile Money", id: gift.transaction_id }));
  }
  if (Number(gift.fee)) lines.push(t("Fee: {fee}. Total paid: {total}.", { fee: kwacha(gift.fee), total: kwacha(gift.total) }));
  const when = gift.received_at || gift.created_at;
  if (when) lines.push(formatDate(when, "dateTime"));
  lines.push("Uniting Presbyterian Church in Zambia");
  return lines.join("\n");
}

// How long to wait before asking the server again: quickly at first, then less often.
export function nextCheckIn(elapsedMs) {
  if (elapsedMs < 60_000) return 3000;
  if (elapsedMs < 5 * 60_000) return 6000;
  return 15_000;
}

// "Didn't get the prompt?" shows after a minute of waiting.
export const RESEND_AFTER_MS = 60_000;

// ---- Talking to the church's server ----

async function request(url, { method = "GET", body, fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method,
      signal: controller.signal,
      headers: body ? { accept: "application/json", "content-type": "application/json" } : { accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

const OFFLINE = () => t("Couldn't reach the church's server. Check your internet connection and try again.");
const SERVER_TROUBLE = () => t("The church's server is having trouble. Please try again in a few minutes.");
const TOO_MANY = () => t("Too many tries in a short time. Wait a minute, then try again.");

// What to tell the giver when the server answers with an error. The server's
// own message comes first: it is written for people (T24). A crash reply
// carries a reference the church office can look up.
export function serverProblem(status, data, fallback) {
  const said = typeof data?.error === "string" ? data.error : typeof data?.detail === "string" ? data.detail : "";
  if (status === 429) return said || TOO_MANY();
  if (status >= 500) return data?.reference && said ? said : SERVER_TROUBLE();
  return said || fallback;
}

// Whether giving is open, the limits, the branch's projects and, with an amount, the fee.
export async function loadGivingInfo({ branch, amount, fetchImpl, base = API_BASE } = {}) {
  const query = new URLSearchParams();
  if (branch) query.set("branch", branch);
  if (amount) query.set("amount", amount);
  const { status, data } = await request(`${base}/app/giving/?${query}`, { fetchImpl, timeoutMs: 10000 });
  if (status === 200 && data) return { ok: true, data };
  if (status === 0) return { ok: false, error: OFFLINE() };
  return { ok: false, error: serverProblem(status, data, t("Giving couldn't be opened. Please try again in a few minutes.")) };
}

// Start a gift. Safe to repeat with the same key: the server returns the gift it already started.
export async function startGift(details, { fetchImpl, base = API_BASE } = {}) {
  const { status, data } = await request(`${base}/app/giving/`, { method: "POST", body: details, fetchImpl });
  if ((status === 200 || status === 201) && data?.token) return { ok: true, gift: data };
  if (status === 0) return { ok: false, error: OFFLINE(), retry: true };
  if (status === 409 && data?.repeat) return { ok: false, error: data.error, repeat: true };
  if (status === 503) return { ok: false, error: t("Giving through the app isn't open yet. Please give at church for now.") };
  // A crash may come after Lipila was asked, so only a refusal can promise no money moved.
  if (status >= 500) {
    const reference = typeof data?.reference === "string"
      ? ` ${t("If it keeps happening, tell the church office this reference: {reference}.", { reference: data.reference })}`
      : "";
    return {
      ok: false,
      error: `${t("The church's server is having trouble, so your gift may not have started. If a Mobile Money prompt arrives, approve it. If not, try again in a few minutes.")}${reference}`,
    };
  }
  const said = serverProblem(status, data, t("Your gift couldn't be started."));
  const none = t("No money was taken.");
  return { ok: false, error: said.includes(none) || /No money was taken/.test(said) ? said : `${said} ${none}` };
}

export async function followGift(token, { fetchImpl, base = API_BASE } = {}) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(token ?? ""))) return { ok: false, gone: true };
  const { status, data } = await request(`${base}/app/giving/${token}/`, { fetchImpl, timeoutMs: 10000 });
  if (status === 200 && data?.token) return { ok: true, gift: data };
  if (status === 404) return { ok: false, gone: true };
  // Shown while waiting, so it says the app keeps checking rather than "try again".
  if (status === 0) return { ok: false, offline: true, error: t("No internet right now. The app will keep checking.") };
  return { ok: false, error: t("The church's server is having trouble. The app will keep checking.") };
}

export async function cancelGift(token, { fetchImpl, base = API_BASE } = {}) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(token ?? ""))) return { ok: false, gone: true };
  const { status, data } = await request(`${base}/app/giving/${token}/cancel/`, { method: "POST", fetchImpl, timeoutMs: 15000 });
  if (status === 200 && data?.token) return { ok: true, gift: data };
  if (status === 404) return { ok: false, gone: true };
  if (status === 0) return { ok: false, offline: true, error: OFFLINE() };
  return { ok: false, error: serverProblem(status, data, t("Couldn't cancel this gift. Please try again.")) };
}

// ---- What is kept on the phone ----

// A gift still waiting is kept so closing the app doesn't lose it. Only its
// token and what to show; the payer's number is not kept here.
export async function readPending(prefs, now = Date.now()) {
  const pending = await readJSON(prefs, GIVING_KEYS.pending, null);
  if (!pending?.token || typeof pending.startedAt !== "number") return null;
  if (now - pending.startedAt > 2 * 24 * 60 * 60 * 1000) return null;
  return pending;
}

export async function writePending(prefs, gift, startedAt = Date.now()) {
  await writeJSON(prefs, GIVING_KEYS.pending, { token: gift.token, startedAt });
}

export async function clearPending(prefs) {
  await prefs.remove(GIVING_KEYS.pending);
}

// The payer's number, only if they chose to remember it.
export async function readNumber(prefs) {
  const saved = await readJSON(prefs, GIVING_KEYS.number, "");
  return normalisePhone(saved) ? saved : "";
}

export async function rememberNumber(prefs, phone, remember) {
  if (remember && normalisePhone(phone)) await writeJSON(prefs, GIVING_KEYS.number, normalisePhone(phone));
  else await prefs.remove(GIVING_KEYS.number);
}

// History of gifts given from this phone: saved locally so receipts work offline
// and "Delete my information" removes them. Never stores the payer's number.
const SNAPSHOT_FIELDS = [
  "token", "reference", "status", "message", "reason", "amount", "fee", "total",
  "giving_type", "project", "network", "transaction_id", "created_at", "received_at",
];

export function giftSnapshot(gift) {
  if (!gift || typeof gift !== "object") return null;
  const out = {};
  for (const field of SNAPSHOT_FIELDS) {
    if (gift[field] !== undefined && gift[field] !== null && gift[field] !== "") out[field] = gift[field];
  }
  if (gift.branch && typeof gift.branch === "object" && (gift.branch.slug || gift.branch.name)) {
    out.branch = { slug: String(gift.branch.slug ?? ""), name: String(gift.branch.name ?? "") };
  }
  return out.token || out.reference ? out : null;
}

function giftTimeMs(gift) {
  const raw = gift?.received_at || gift?.created_at;
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export function mergeGift(list, gift) {
  const snap = giftSnapshot(gift);
  if (!snap) return Array.isArray(list) ? list : [];
  const items = Array.isArray(list) ? list.filter((item) => item && typeof item === "object") : [];
  const match = (item) => (snap.token && item.token === snap.token)
    || (!snap.token && snap.reference && item.reference === snap.reference);
  const existing = items.find(match);
  const merged = existing ? { ...existing, ...snap } : snap;
  const rest = items.filter((item) => !match(item));
  const next = [merged, ...rest];
  next.sort((a, b) => giftTimeMs(b) - giftTimeMs(a));
  return next.slice(0, HISTORY_LIMIT);
}

export async function readHistory(prefs) {
  const saved = await readJSON(prefs, GIVING_KEYS.history, []);
  if (!Array.isArray(saved)) return [];
  return saved.map(giftSnapshot).filter(Boolean).sort((a, b) => giftTimeMs(b) - giftTimeMs(a));
}

export async function saveGiftToHistory(prefs, gift) {
  const current = await readHistory(prefs);
  const next = mergeGift(current, gift);
  await writeJSON(prefs, GIVING_KEYS.history, next);
  return next;
}

export function needsRefresh(gift) {
  return Boolean(gift?.token && REFRESHABLE.has(gift.status));
}

export async function refreshHistory(prefs, { fetchImpl, base = API_BASE, limit = 10 } = {}) {
  let list = await readHistory(prefs);
  const targets = list.filter(needsRefresh).slice(0, limit);
  if (!targets.length) return { list, updated: false, offline: false };
  let updated = false;
  let offline = false;
  for (const item of targets) {
    const answer = await followGift(item.token, { fetchImpl, base });
    if (answer.ok && answer.gift) {
      list = mergeGift(list, answer.gift);
      updated = true;
    } else if (answer.offline) {
      offline = true;
      break;
    }
  }
  if (updated) await writeJSON(prefs, GIVING_KEYS.history, list);
  return { list, updated, offline };
}

export function historySummary(list) {
  let receivedCount = 0;
  let totalCents = 0;
  for (const item of list ?? []) {
    if (item?.status !== "received") continue;
    const amount = Number(item.amount);
    if (!Number.isFinite(amount)) continue;
    receivedCount += 1;
    totalCents += Math.round(amount * 100);
  }
  return { receivedCount, receivedTotal: totalCents / 100 };
}
