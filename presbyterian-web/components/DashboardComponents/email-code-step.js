"use client";

import { useActionState } from "react";
import { sendEmailCode } from "@/app/dashboard/actions";
import CodeForm from "./code-form";

// The second step by email: the code went when the password was checked; this can
// send another, or the first if that couldn't go.
export default function EmailCodeStep({ emailHint, sent }) {
  const [state, send, pending] = useActionState(sendEmailCode, { sent, error: null, notice: null });
  const where = emailHint ? <strong>{emailHint}</strong> : "your email address";

  return (
    <>
      {state.sent ? (
        <p className="dash-text">We&apos;ve sent a 6-digit code to {where}. It works for 10 minutes. If it isn&apos;t there, look in spam or junk.</p>
      ) : (
        <p className="dash-text">We&apos;ll send a 6-digit code to {where}.</p>
      )}
      {state.sent && <CodeForm way="email" />}
      <form action={send} className="dash-resend">
        <p className="dash-notice" role="status" hidden={!state.notice}>{state.notice}</p>
        <p className="dash-error" role="alert">{state.error}</p>
        <button type="submit" className={state.sent ? "dash-link-button" : "btn-primary dash-submit"} disabled={pending}>
          {pending ? "Sending…" : state.sent ? "Send a new code" : "Email me a code"}
        </button>
      </form>
    </>
  );
}
