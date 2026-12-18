"use client";

import { useState, useTransition } from "react";
import { connectYouTube, disconnectYouTube } from "@/app/dashboard/youtube-actions";
import { connectedSince } from "@/Utilities/youtubeConnect.mjs";
import { useConfirm } from "./confirm-dialog";

// The branch's YouTube channel (docs/design/STAFF-APP.md, T30). Connecting lets the branch's
// minister and media team go live from the UPCZ app, and brings the channel's videos into
// Sermons by themselves. Google's permission stays on our server.
export default function YouTubeCard({ branch, status, notice, problem }) {
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [confirm, dialog] = useConfirm();
  const connected = status.connected;
  const broken = status.needs_connecting_again;

  function connect() {
    setError(null);
    startTransition(async () => {
      const result = await connectYouTube(branch);
      if (result?.error) setError(result.error);
    });
  }

  async function disconnect() {
    const yes = await confirm({
      title: "Disconnect the YouTube channel?",
      message:
        "Nobody at the branch will be able to go live from the app until it's connected again. Its videos " +
        "already in Sermons stay, and new ones keep arriving.",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!yes) return;
    setError(null);
    startTransition(async () => {
      const result = await disconnectYouTube(branch);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <section className="dash-section dash-youtube" id="youtube" aria-labelledby="youtube-heading">
      <h2 id="youtube-heading" className="dash-subheading">YouTube channel</h2>
      {notice && <p className="dash-notice" role="status">{notice}</p>}
      {(problem || error) && <p className="dash-notice dash-notice-ai" role="alert">{error || problem}</p>}

      {connected ? (
        <>
          <p className="dash-text">
            <strong>{status.channel_title || status.channel_id}</strong> is connected
            {status.connected_by ? `, by ${status.connected_by}` : ""}
            {connectedSince(status.connected_at) ? ` on ${connectedSince(status.connected_at)}` : ""}. Its videos and
            finished live services arrive in Sermons by themselves.
          </p>
          {broken && (
            <p className="dash-notice dash-notice-ai" role="alert">
              Google no longer accepts UPCZ&apos;s permission for this channel, so nobody can go live from the app.
              Please connect it again.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="dash-text">
            Connect your branch&apos;s YouTube channel so its minister and media team can go live from the UPCZ app,
            and its videos arrive in Sermons by themselves.
          </p>
          {status.youtube_channel_id && (
            <p className="dash-text dash-muted">
              Videos already arrive from channel {status.youtube_channel_id}. Connecting adds going live.
            </p>
          )}
        </>
      )}

      {!status.set_up ? (
        <p className="dash-text dash-muted">
          Connecting isn&apos;t set up yet. The church&apos;s Google Cloud project is still to be made.
        </p>
      ) : status.can_connect ? (
        <>
          {!connected && (
            <p className="dash-text dash-muted">
              Google will ask you to sign in. Use the Google account that manages the channel, and choose the channel
              if Google asks which one.
            </p>
          )}
          <div className="dash-actions-row">
            <button type="button" className="btn-primary" onClick={connect} disabled={pending}>
              {pending ? "Opening Google…" : connected ? "Connect again" : "Connect YouTube"}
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
          {connected ? "Only" : "Ask"} the branch&apos;s minister or a national admin{connected ? " can change this." : " to connect it."}
        </p>
      )}
      {dialog}
    </section>
  );
}
