"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setMayGoLive } from "@/app/dashboard/staff-actions";
import { useConfirm } from "./confirm-dialog";

// The branch's media team (T31): who may go live on the branch's YouTube channel from the app.
export default function GoLiveSwitch({ id, name, branchName, mayGoLive, minister }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [outcome, setOutcome] = useState(null);
  const [confirm, dialog] = useConfirm();

  async function change(on) {
    if (on && !(await confirm({
      title: `Let ${name} go live?`,
      message: `They'll be able to start a live service on ${branchName}'s YouTube channel from the UPCZ app. It's public unless they choose otherwise.`,
      confirmLabel: "Let them go live",
    }))) return;
    setOutcome(null);
    startTransition(async () => {
      const result = await setMayGoLive(id, on);
      setOutcome(result);
      if (!result.error) router.refresh();
    });
  }

  return (
    <section className="dash-panel" id="go-live">
      <h2 className="dash-subheading">Going live</h2>
      {minister ? (
        <p className="dash-text">As {branchName}&apos;s minister, they can always go live on its YouTube channel from the UPCZ app.</p>
      ) : (
        <>
          <p className="dash-text">
            {mayGoLive
              ? `On ${branchName}'s media team: they may go live on its YouTube channel from the UPCZ app.`
              : `Not on ${branchName}'s media team. Switch this on for people who film the services.`}
          </p>
          <div className="dash-links dash-links-spaced">
            {mayGoLive ? (
              <button type="button" className="dash-quiet-button" disabled={pending} onClick={() => change(false)}>
                Stop them going live
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={pending} onClick={() => change(true)}>
                Let them go live
              </button>
            )}
          </div>
        </>
      )}
      <div role="status">
        {outcome?.error && <p className="dash-error">{outcome.error}</p>}
        {outcome && !outcome.error && (
          <p className="dash-notice">{outcome.done ? "They may go live now." : "They can no longer go live."}</p>
        )}
      </div>
      {dialog}
    </section>
  );
}
