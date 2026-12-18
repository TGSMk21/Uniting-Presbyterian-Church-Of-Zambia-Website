import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";

export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || "";

export function youtubeWatchUrl(videoId: string) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

// YouTube opens in the YouTube app when it's there.
export function openVideo(videoId: string) {
  void Linking.openURL(youtubeWatchUrl(videoId)).catch(() => {});
}

// A web page opens in a browser sheet over the app, so Back returns here.
export function openPage(url: string) {
  void WebBrowser.openBrowserAsync(url, { toolbarColor: "#182868", controlsColor: "#FFFFFF" }).catch(() => {
    void Linking.openURL(url).catch(() => {});
  });
}

// A branch's WhatsApp, Facebook or YouTube page: their own app when the phone has it.
export function openLink(url: string) {
  void Linking.openURL(url).catch(() => openPage(url));
}
