"use client";

import { useState } from "react";
import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { passkeySignInOptions, signInWithPasskey } from "@/app/dashboard/actions";
import { passkeyProblem } from "@/Utilities/twoStep.mjs";

export default function PasskeySignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function usePasskey() {
    setError(null);
    if (!browserSupportsWebAuthn()) {
      setError("This browser can't use passkeys. Please use another way.");
      return;
    }
    setBusy(true);
    try {
      const { options, error: refused } = await passkeySignInOptions();
      if (!options) {
        setError(refused);
        return;
      }
      let credential;
      try {
        credential = await startAuthentication({ optionsJSON: options });
      } catch (problem) {
        setError(passkeyProblem(problem));
        return;
      }
      // Signs in and moves on; it only comes back with a problem.
      const result = await signInWithPasskey(credential);
      if (result?.error) setError(result.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dash-form">
      <p className="dash-error" role="alert">{error}</p>
      <button type="button" className="btn-primary dash-submit" onClick={usePasskey} disabled={busy} autoFocus>
        {busy ? "Waiting for your passkey…" : "Use passkey"}
      </button>
    </div>
  );
}
