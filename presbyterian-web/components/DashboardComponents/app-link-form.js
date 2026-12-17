"use client";

import { useActionState, useEffect } from "react";
import { linkApp } from "@/app/dashboard/app-link-actions";

// Confirms, then hands the one-time pass to the UPCZ app on this phone.
export default function AppLinkForm({ challenge, state: linkState }) {
  const [state, action, pending] = useActionState(linkApp, { error: null, url: null });

  useEffect(() => {
    if (state.url) window.location.href = state.url;
  }, [state.url]);

  if (state.url) {
    return (
      <div className="dash-form">
        <p className="dash-text" role="status">Opening the UPCZ app.</p>
        {/* In case the browser doesn't open the app by itself. */}
        <a href={state.url} className="btn-primary dash-submit">Open the UPCZ app</a>
      </div>
    );
  }

  return (
    <form action={action} className="dash-form">
      <input type="hidden" name="challenge" value={challenge} />
      <input type="hidden" name="state" value={linkState} />
      <p className="dash-error" role="alert">{state.error}</p>
      <button type="submit" className="btn-primary dash-submit" disabled={pending}>
        {pending ? "Signing in" : "Continue to the app"}
      </button>
    </form>
  );
}
