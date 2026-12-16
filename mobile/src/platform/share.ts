// Sharing text, and a receipt as a picture.
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";
import { captureRef } from "react-native-view-shot";
import type { RefObject } from "react";

export async function shareText({ title, text }: { title: string; text: string }) {
  try {
    if (Platform.OS === "web") {
      const nav = globalThis.navigator as Navigator | undefined;
      if (nav?.share) {
        await nav.share({ title, text });
        return "shared";
      }
      await nav?.clipboard?.writeText([title, text].filter(Boolean).join("\n\n"));
      return "copied";
    }
    const result = await Share.share({ title, message: text });
    return result.action === Share.dismissedAction ? "cancelled" : "shared";
  } catch {
    return "failed";
  }
}

export async function sharePicture(ref: RefObject<unknown>, title: string) {
  if (Platform.OS === "web" || !(await Sharing.isAvailableAsync())) return "unavailable";
  try {
    const uri = await captureRef(ref as Parameters<typeof captureRef>[0], { format: "png", quality: 1, result: "tmpfile" });
    await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: title });
    return "shared";
  } catch {
    return "failed";
  }
}
