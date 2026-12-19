"use client";

import { useActionState } from "react";
import { verifyCode } from "@/app/dashboard/actions";

const LABELS = { email: "6-digit code", app: "6-digit code", recovery: "Recovery code" };

export default function CodeForm({ way = "app" }) {
  const [state, action, pending] = useActionState(verifyCode, { error: null });
  const digits = way !== "recovery";

  return (
    <form action={action} className="dash-form">
      <input type="hidden" name="way" value={way} />
      <label className="dash-field">
        <span>{LABELS[way] || "Code"}</span>
        <input
          name="code" type="text" autoComplete="one-time-code" autoCapitalize="none" spellCheck="false"
          inputMode={digits ? "numeric" : "text"} maxLength={digits ? 8 : 40} autoFocus required
        />
      </label>
      <p className="dash-error" role="alert">{state.error}</p>
      <button type="submit" className="btn-primary dash-submit" disabled={pending}>
        {pending ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}
