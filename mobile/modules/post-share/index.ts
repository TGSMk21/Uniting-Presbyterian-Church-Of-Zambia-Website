// The app's own Android share helper (T33). Android's share menu takes a picture and words
// together only through one intent with both in it, which neither React Native's Share nor
// expo-sharing sends. Missing on the web preview, where src/platform/postShare.web.ts is used.
import { requireOptionalNativeModule } from "expo";

type PostShareModule = {
  // file: a file:// address in the app's cache, or "" for words alone. app: a package to try
  // first (Facebook); without it, or if it isn't installed, the share menu opens.
  // Answers "app" when the named app opened, "menu" when the share menu did.
  share(file: string, mimeType: string, text: string, title: string, app: string): Promise<"app" | "menu">;
};

export default requireOptionalNativeModule<PostShareModule>("UpczPostShare");
