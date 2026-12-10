import { Share } from "@capacitor/share";
import { isNative } from "./device.js";

export async function shareText({ title, text }, { native = isNative(), plugin = Share } = {}) {
  if (native) {
    try {
      await plugin.share({ title, text, dialogTitle: "Share" });
      return "shared";
    } catch (error) {
      return /cancel/i.test(String(error?.message)) ? "cancelled" : "failed";
    }
  }
  const nav = globalThis.navigator;
  if (nav?.share) {
    try {
      await nav.share({ title, text });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText([title, text].filter(Boolean).join("\n\n"));
      return "copied";
    } catch {
      return "failed";
    }
  }
  return "failed";
}
