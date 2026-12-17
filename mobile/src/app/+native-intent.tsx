// Links into the app. The website's staff sign-in answer (upcz://staff-sign-in) is not
// a screen: while the app is open, the sign-in browser hears it itself. If the phone
// closed the app meanwhile, the answer is handed to the staff sign-in and You opens.
import { isReturnUrl } from "../lib/staff.js";
import { deliverReturn } from "../state/staff";

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (isReturnUrl(path) || /^\/?staff-sign-in(\?|$)/.test(path)) {
    if (!initial) return null;
    const url = isReturnUrl(path) ? path : `upcz://${path.replace(/^\//, "")}`;
    deliverReturn(url);
    return "/you";
  }
  return path;
}
