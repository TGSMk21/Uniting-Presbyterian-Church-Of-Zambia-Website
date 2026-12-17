// Opens the church's website to sign a staff member in, and hears its answer.
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { challengeFor, makeState, makeVerifier, RETURN_URL, signInUrl } from "../lib/staff.js";

const sha256Base64 = (text: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, { encoding: Crypto.CryptoEncoding.BASE64 });

export async function newSignIn() {
  const verifier = makeVerifier(Crypto.getRandomBytes);
  const state = makeState(Crypto.getRandomBytes);
  const challenge = await challengeFor(verifier, sha256Base64);
  return { verifier, state, url: signInUrl({ challenge, state }) };
}

// The website's answer (the app's own address with the pass), or null if the person closed it.
export async function openSignIn(url: string): Promise<string | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, RETURN_URL, { showInRecents: true });
  return result.type === "success" ? result.url : null;
}

export function deviceInfo() {
  const constants = (Platform.constants ?? {}) as { Brand?: string; Model?: string };
  return { brand: constants.Brand ?? "", model: constants.Model ?? (Platform.OS === "web" ? "Web browser" : "") };
}
