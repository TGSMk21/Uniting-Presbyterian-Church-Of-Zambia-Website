// What the dashboard says when something fails on the server's side (T24).
//
// Each failure message says what happened and to try again; this adds who can
// help if trying again doesn't work, with the reference the API gave for a
// crash (E-7F3K2Q), so the church office can find the details in the logs.
// "Too many tries" uses the API's own wait message, which says how long.

export const WAIT = "Too many tries in a short time. Wait a minute, then try again.";
const REFERENCE = /^E-[2-9A-HJ-NP-Z]{6}$/;

export function reference(data) {
  return typeof data?.reference === "string" && REFERENCE.test(data.reference) ? data.reference : "";
}

export function trouble(message, status, data) {
  if (status === 429) return typeof data?.detail === "string" && data.detail ? data.detail : WAIT;
  const ref = reference(data);
  return ref
    ? `${message} If it keeps happening, tell the church office this reference: ${ref}.`
    : `${message} If it keeps happening, tell the church office.`;
}
