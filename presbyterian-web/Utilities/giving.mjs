// The dashboard's Giving section (docs/design/GIVING.md). Each branch's finance admin
// sees their own branch; superusers see every branch. The API checks every request;
// these helpers only decide what to offer and build safe addresses.
import { isBranchSlug } from "./branchContent.mjs";
import { trouble } from "./problems.mjs";

export const GIVING_TYPES = [
  { value: "tithe", label: "Tithe" },
  { value: "offering", label: "Offering" },
  { value: "project", label: "Project" },
];

export const GIFT_STATUSES = [
  { value: "received", label: "Received" },
  { value: "pending", label: "Waiting for the payer" },
  { value: "held", label: "Held for checking" },
  { value: "no_answer", label: "No answer" },
  { value: "failed", label: "Failed" },
  { value: "void", label: "Voided" },
];

export const SOURCES = [
  { value: "app", label: "The app" },
  { value: "staff", label: "Entered by staff" },
];

export const PAYOUT_STATUSES = {
  waiting: "About to be sent",
  sent: "Sent, waiting for Lipila",
  paid: "Paid",
  failed: "Failed",
  held: "Held for checking",
};

const STATUS_TONES = { received: "success", paid: "success", held: "warning", failed: "warning", no_answer: "warning" };

export function canSeeGiving(staff) {
  return Boolean(staff?.is_superuser || (staff?.role === "finance_admin" && staff?.branch?.slug));
}

// Where Giving opens: a finance admin goes straight to their own branch.
export function givingHome(staff) {
  if (staff?.is_superuser) return "/dashboard/giving";
  if (canSeeGiving(staff)) return `/dashboard/giving/${encodeURIComponent(staff.branch.slug)}`;
  return null;
}

export function givingNav(staff) {
  if (!canSeeGiving(staff)) return [];
  const items = [{ href: givingHome(staff), label: "Giving", icon: "giving" }];
  if (staff.is_superuser) items.push({ href: "/dashboard/wallets", label: "Branch wallets", icon: "wallets" });
  return items;
}

// "K1,234.50". Amounts arrive from the API as text, such as "1234.50".
export function kwacha(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "K0.00";
  const text = Math.abs(number).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${number < 0 ? "-" : ""}K${text}`;
}

export function labelOf(list, value) {
  return list.find((item) => item.value === value)?.label ?? value ?? "";
}

// Lipila names networks like "AirtelMoney"; wallets use short codes. Both read as the brand name.
const NETWORK_LABELS = {
  airtel: "Airtel Money", airtelmoney: "Airtel Money",
  mtn: "MTN MoMo", mtnmoney: "MTN MoMo", mtnmomo: "MTN MoMo",
  zamtel: "Zamtel Kwacha", zamtelkwacha: "Zamtel Kwacha", zamtelmoney: "Zamtel Kwacha",
};

export function networkLabel(network) {
  const key = String(network ?? "").replace(/[^a-z]/gi, "").toLowerCase();
  return NETWORK_LABELS[key] ?? String(network ?? "");
}

export function statusTone(status) {
  return STATUS_TONES[status] ?? "neutral";
}

// "2026-03" as "Mar 2026".
export function monthLabel(month) {
  const match = /^(\d{4})-(\d{2})$/.exec(month || "");
  if (!match) return "";
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[Number(match[2]) - 1]} ${match[1]}`;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED = {
  type: new Set(GIVING_TYPES.map((t) => t.value)),
  source: new Set(SOURCES.map((s) => s.value)),
  status: new Set(GIFT_STATUSES.map((s) => s.value)),
};

// The list's filters from the page address, kept only when they're valid: "?type=tithe&…" or "".
export function giftFilters(params = {}, { withPage = true } = {}) {
  const query = new URLSearchParams();
  for (const name of ["from", "to"]) {
    const value = String(params[name] ?? "");
    if (DATE.test(value)) query.set(name, value);
  }
  for (const name of ["type", "source", "status"]) {
    const value = String(params[name] ?? "");
    if (ALLOWED[name].has(value)) query.set(name, value);
  }
  const text = String(params.q ?? "").trim().slice(0, 100);
  if (text) query.set("q", text);
  const page = Number(params.page);
  if (withPage && Number.isInteger(page) && page > 1 && page < 10000) query.set("page", String(page));
  const result = query.toString();
  return result ? `?${result}` : "";
}

export function givingApiPath(branch, kind, params = {}) {
  if (!isBranchSlug(branch)) return null;
  const base = `/staff/${encodeURIComponent(branch)}`;
  if (kind === "gifts") return `${base}/giving/${giftFilters(params)}`;
  if (kind === "export") return `${base}/giving/export/${giftFilters(params, { withPage: false })}`;
  if (kind === "summary") {
    const year = Number(params.year);
    return `${base}/giving/summary/${Number.isInteger(year) && year >= 2000 && year <= 2100 ? `?year=${year}` : ""}`;
  }
  if (kind === "payouts") return `${base}/payouts/`;
  return null;
}

// The dashboard's own download link, with the list's filters.
export function givingExportHref(branch, params = {}) {
  return `/dashboard/giving/${encodeURIComponent(branch)}/export${giftFilters(params, { withPage: false })}`;
}

// A hand-entered record from the form. Empty optional fields are left out.
export function handEnteredBody(form) {
  const get = (name) => String(form.get(name) ?? "").trim();
  const body = {
    giving_type: get("giving_type"),
    amount: get("amount"),
    payment_method: get("payment_method"),
    member_name: get("member_name"),
    notes: get("notes"),
  };
  if (get("date")) body.date = get("date");
  if (get("reference_number")) body.reference_number = get("reference_number");
  if (body.giving_type === "project" && get("project")) body.project = Number(get("project"));
  return body;
}

// The API's error answer as one sentence for the page.
export function apiError(data, status) {
  const failed = () => trouble("This couldn't be saved. Please try again in a moment.", status, data);
  if (status === 429 || status >= 500 || !data || typeof data !== "object") return failed();
  if (typeof data.detail === "string") return data.detail;
  if (typeof data.error === "string") return data.error;
  const messages = Object.values(data).flat().filter((item) => typeof item === "string");
  return messages.length ? messages.join(" ") : failed();
}
