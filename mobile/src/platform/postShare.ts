// Post to WhatsApp and Post to Facebook (docs/design/SOCIAL.md, stage 1, T33).
// WhatsApp: Android's share menu opens with the picture and the words together.
// Facebook: Facebook doesn't take words from other apps, so they are copied first, then
// Facebook opens with the picture and the person pastes them.
import * as Clipboard from "expo-clipboard";
import { Directory, File, Paths } from "expo-file-system";
import { Share } from "react-native";
import PostShare from "../../modules/post-share";
import { FACEBOOK_APP, pictureName, pictureType, wordsFor } from "../lib/socialPosts.js";

export type SharePost = {
  id: number; title: string; facebook_text: string; whatsapp_text: string; link: string; picture: string;
};
// "app": Facebook opened. "menu": the share menu opened. "words": only the words could be
// shared (no picture, or it couldn't be fetched). "failed": nothing opened.
export type ShareResult = { opened: "app" | "menu" | "words" | "failed"; copied: boolean; pictureMissing: boolean };

// The picture, saved in the app's cache for the app it is shared with. null if it couldn't be.
async function savePicture(post: SharePost): Promise<File | null> {
  if (!/^https?:\/\//.test(post.picture)) return null;
  try {
    const folder = new Directory(Paths.cache, "post-share");
    folder.create({ idempotent: true, intermediates: true });
    const saved = await File.downloadFileAsync(post.picture, new File(folder, pictureName(post)), { idempotent: true });
    return saved.exists && (saved.size ?? 0) > 0 ? saved : null;
  } catch {
    return null;
  }
}

async function wordsOnly(text: string, title: string): Promise<ShareResult["opened"]> {
  try {
    if (PostShare) {
      await PostShare.share("", "text/plain", text, title, "");
      return "words";
    }
    const answer = await Share.share({ title, message: text });
    return answer.action === Share.dismissedAction ? "failed" : "words";
  } catch {
    return "failed";
  }
}

export async function shareToWhatsApp(post: SharePost): Promise<ShareResult> {
  const text = wordsFor(post, "whatsapp");
  const picture = post.picture ? await savePicture(post) : null;
  const pictureMissing = Boolean(post.picture) && !picture;
  if (!picture || !PostShare) return { opened: await wordsOnly(text, "Post to WhatsApp"), copied: false, pictureMissing };
  try {
    const opened = await PostShare.share(picture.uri, pictureType(picture.name), text, "Post to WhatsApp", "");
    return { opened, copied: false, pictureMissing };
  } catch {
    return { opened: "failed", copied: false, pictureMissing };
  }
}

export async function shareToFacebook(post: SharePost): Promise<ShareResult> {
  const text = wordsFor(post, "facebook");
  let copied = false;
  try {
    copied = await Clipboard.setStringAsync(text);
  } catch {
    copied = false;
  }
  const picture = post.picture ? await savePicture(post) : null;
  const pictureMissing = Boolean(post.picture) && !picture;
  try {
    if (!PostShare) return { opened: await wordsOnly(text, "Post to Facebook"), copied, pictureMissing };
    // Without a picture, Facebook takes a link and nothing else.
    const opened = picture
      ? await PostShare.share(picture.uri, pictureType(picture.name), "", "Post to Facebook", FACEBOOK_APP)
      : await PostShare.share("", "text/plain", post.link || text, "Post to Facebook", FACEBOOK_APP);
    return { opened, copied, pictureMissing };
  } catch {
    return { opened: "failed", copied, pictureMissing };
  }
}

export async function copyWords(text: string) {
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}
