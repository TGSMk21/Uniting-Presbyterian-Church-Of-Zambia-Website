// The web preview (used for checks on a computer) has no Android share menu: the words are
// copied, and the browser's own share is used when it has one, with the words only.
import { wordsFor } from "../lib/socialPosts.js";

export type SharePost = {
  id: number; title: string; facebook_text: string; whatsapp_text: string; link: string; picture: string;
};
export type ShareResult = { opened: "app" | "menu" | "words" | "failed"; copied: boolean; pictureMissing: boolean };

export async function copyWords(text: string) {
  try {
    await globalThis.navigator?.clipboard?.writeText(text);
    return true;
  } catch {
    return false;
  }
}

async function share(post: SharePost, platform: "whatsapp" | "facebook"): Promise<ShareResult> {
  const text = wordsFor(post, platform);
  const copied = await copyWords(text);
  const nav = globalThis.navigator as Navigator | undefined;
  if (nav?.share) {
    try {
      await nav.share({ title: post.title, text });
      return { opened: "words", copied, pictureMissing: false };
    } catch {
      // Closed, or not allowed here: the words are copied all the same.
    }
  }
  return { opened: "failed", copied, pictureMissing: false };
}

export const shareToWhatsApp = (post: SharePost) => share(post, "whatsapp");
export const shareToFacebook = (post: SharePost) => share(post, "facebook");
