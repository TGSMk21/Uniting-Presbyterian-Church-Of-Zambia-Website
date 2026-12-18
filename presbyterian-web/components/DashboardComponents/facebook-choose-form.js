"use client";

import { useActionState } from "react";
import { chooseFacebookPage } from "@/app/dashboard/facebook-actions";

// The pages a person may post to, to choose the branch's one (T34).
export default function FacebookChooseForm({ pages }) {
  const [state, action, pending] = useActionState(chooseFacebookPage, { error: null });
  return (
    <form action={action} className="dash-form">
      <fieldset className="dash-choice">
        <legend>Pages</legend>
        {pages.map((page, index) => (
          <label key={page.id} className="dash-check">
            <input type="radio" name="page_id" value={page.id} defaultChecked={index === 0} required />
            <span>{page.name}</span>
          </label>
        ))}
      </fieldset>
      {state?.error && <p className="dash-error" role="alert">{state.error}</p>}
      <div className="dash-actions-row">
        <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Connecting…" : "Connect this page"}</button>
      </div>
    </form>
  );
}
