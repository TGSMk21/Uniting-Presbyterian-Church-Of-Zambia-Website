"use client";

import { useState, useTransition } from "react";
import { connectFacebook, disconnectFacebook } from "@/app/dashboard/facebook-actions";
import { connectedSince } from "@/Utilities/youtubeConnect.mjs";
import { useConfirm } from "./confirm-dialog";

// The branch's Facebook page (docs/design/SOCIAL.md, T34). Connected, approved posts with a day
// and time go to the page by themselves. Facebook's permission stays on our server.
export default function FacebookCard({ scope, status, notice, problem }) {
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [confirm, dialog] = useConfirm();
  const connected = status.connected;
  const broken = status.needs_connecting_again;
  const who = scope === "national" ? "a national admin" : "the branch\u2019s minister or a national admin";

  function connect() {
    setError(null);
    startTransition(async () => {
      const result = await connectFacebook(scope);
      if (result?.error) setError(result.error);
    });
  }

  async function disconnect() {
    const planned = status.planned_there;
    const yes = await confirm({
      title: "Disconnect the Facebook page?",
      message:
        (planned ? `The ${planned === 1 ? "post" : `${planned} posts`} planned on Facebook will be taken back. ` : "") +
        "Approved posts will need sharing from the phone until the page is connected again.",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!yes) return;
    setError(null);
    startTransition(async () => {
      const result = await disconnectFacebook(scope);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <section className="dash-section dash-youtube" id="facebook" aria-labelledby="facebook-heading">
      <h2 id="facebook-heading" className="dash-subheading">Facebook page</h2>
      {notice && <p className="dash-notice" role="status">{notice}</p>}
      {(problem || error) && <p className="dash-notice dash-notice-ai" role="alert">{error || problem}</p>}

      {connected ? (
        <>
          <p className="dash-text">
            <strong>{status.page_name || status.page_id}</strong> is connected
            {status.connected_by ? `, by ${status.connected_by}` : ""}
            {connectedSince(status.connected_at) ? ` on ${connectedSince(status.connected_at)}` : ""}. Approved posts
            with a day and time go to the page by themselves.
            {status.planned_there ? ` ${status.planned_there} planned there now.` : ""}
          </p>
          {broken && (
            <p className="dash-notice dash-notice-ai" role="alert">
              Facebook no longer accepts UPCZ&apos;s permission for this page, so posts need sharing from the phone.
              Please connect it again.
            </p>
          )}
        </>
      ) : (
        <p className="dash-text">
          Connect the Facebook page and approved posts with a day and time go out by themselves, even when nobody is
          at a phone.
        </p>
      )}

      {!status.set_up ? (
        <p className="dash-text dash-muted">
          Connecting isn&apos;t set up yet. The church&apos;s Meta app is still to be made and approved.
        </p>
      ) : status.can_connect ? (
        <>
          {!connected && (
            <p className="dash-text dash-muted">
              Facebook will ask you to sign in. Use an account that is an admin or editor of the page, choose the page,
              and leave every permission switched on.
            </p>
          )}
          <div className="dash-actions-row">
            <button type="button" className="btn-primary" onClick={connect} disabled={pending}>
              {pending ? "Opening Facebook…" : connected ? "Connect again" : "Connect Facebook"}
            </button>
            {connected && (
              <button type="button" className="dash-danger-button" onClick={disconnect} disabled={pending}>
                Disconnect
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="dash-text dash-muted">
          {connected ? `Only ${who} can change this.` : `Ask ${who} to connect it.`}
        </p>
      )}
      {dialog}
    </section>
  );
}
