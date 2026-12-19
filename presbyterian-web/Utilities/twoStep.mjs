// Two-step sign-in choices (T37): a code by email (the default), a passkey or the
// authenticator app, plus recovery codes. Pure helpers, tested in tests/twoStep.test.mjs.

export const TWO_STEP_COOKIE = "upcz_two_step";
export const WAYS = ["email", "passkey", "app"];

export const WAY_NAMES = {
  email: "Code by email",
  passkey: "Passkey",
  app: "Authenticator app",
  recovery: "Recovery code",
};

// What sign-in remembers between the password and the second step. Not secret: the
// challenge cookie is what proves the password was right.
export function twoStepInfo(data) {
  const methods = Array.isArray(data?.methods) ? data.methods.filter((m) => WAYS.includes(m)) : [];
  return {
    methods: methods.length ? methods : ["app"],
    recovery: data?.recovery_codes !== false,
    emailHint: typeof data?.email_hint === "string" ? data.email_hint.slice(0, 120) : "",
    sent: false,
  };
}

export function readTwoStep(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    const info = twoStepInfo({ methods: parsed.methods, recovery_codes: parsed.recovery, email_hint: parsed.emailHint });
    return { ...info, sent: parsed.sent === true };
  } catch {
    return null;
  }
}

// The way the page shows: the one asked for if it is on, else the first one.
export function currentWay(info, asked) {
  const ways = waysFor(info);
  return ways.includes(asked) ? asked : ways[0];
}

export function waysFor(info) {
  const methods = info?.methods?.length ? info.methods : ["app"];
  return info?.recovery ? [...methods, "recovery"] : methods;
}

export function otherWays(info, current) {
  return waysFor(info).filter((way) => way !== current);
}

export function codeFailureMessage(status, way) {
  if (status === 401) {
    if (way === "email") return "That code isn't right. Please check the newest email and try again.";
    if (way === "recovery") return "That recovery code isn't right, or it has been used. Please try another.";
    return "That code isn't right. Please try the newest one.";
  }
  if (status === 429) return "Too many attempts. Please wait 15 minutes and try again.";
  return "Sign-in isn't available right now. Please try again in a few minutes. If it keeps happening, tell the church office.";
}

// What the browser said when a passkey wasn't used.
export function passkeyProblem(error, adding = false) {
  const name = error?.name || "";
  const code = error?.code || "";
  if (code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || name === "InvalidStateError") {
    return adding ? "This phone or computer already has a passkey for your account." : "That passkey couldn't be used. Please try again, or use another way.";
  }
  if (name === "NotAllowedError" || name === "AbortError") {
    return adding
      ? "The passkey wasn't made. If you meant to add one, please try again."
      : "The passkey wasn't used. Please try again, or use another way.";
  }
  if (name === "NotSupportedError" || name === "SecurityError") {
    return "This browser can't use passkeys here. Please use another way.";
  }
  return adding ? "The passkey couldn't be added. Please try again." : "The passkey couldn't be used. Please try again, or use another way.";
}

// A name to suggest for a new passkey, from the browser's description of itself.
export function suggestedPasskeyName(userAgent = "") {
  const ua = String(userAgent);
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android phone";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows computer";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Linux/.test(ua)) return "Linux computer";
  return "Passkey";
}

export function cleanPasskeyName(name) {
  const cleaned = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return cleaned || "Passkey";
}

// For the overview: "On (code by email)", naming the way asked for first, or "Off".
export function twoStepSummary(methods) {
  if (!Array.isArray(methods) || methods.length === 0) return "Off";
  const first = WAY_NAMES[methods[0]];
  return first ? `On (${first.toLowerCase()})` : "On";
}
