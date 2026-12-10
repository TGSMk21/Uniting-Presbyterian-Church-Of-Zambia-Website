import { useState } from "react";
import { motion } from "motion/react";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import Page from "./Page.jsx";
import { shareText } from "../lib/share.js";
import HeartButton from "../components/HeartButton.jsx";
import { isFaved, messageFavItem } from "../lib/favourites.js";
import { useResource } from "../lib/useResource.js";
import { messageResource } from "../lib/resources.js";

export default function MessagePage({ message, onBack, favs, onToggleFav, branchSlug = "" }) {
  const [shareState, setShareState] = useState(null);
  const hasBody = typeof message?.message === "string";
  const entry = useResource(!hasBody && branchSlug && message?.id != null ? messageResource(branchSlug, message.id) : null);
  const loaded = hasBody ? message : entry.data;
  const ready = typeof loaded?.message === "string";
  const current = loaded ?? message;
  const loading = !ready && entry.status === "loading";
  const unavailable = !ready && !loading;
  const paragraphs = ready ? loaded.message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : [];

  const onShare = async () => {
    if (!ready) return;
    const result = await shareText({
      title: loaded.title,
      text: [loaded.title, loaded.reference_verse, loaded.message].filter(Boolean).join("\n\n"),
    });
    if (result === "copied" || result === "shared") {
      setShareState(result === "copied" ? "Copied" : "Shared");
      setTimeout(() => setShareState(null), 2000);
    }
  };

  return (
    <Page title="Daily message" onBack={onBack}>
      <article className="reading selectable">
        <div className="card-head">
          <p className="t-overline">
            Daily message{current.date ? ` · ${new Date(`${String(current.date).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}
          </p>
          {ready && (
            <HeartButton active={isFaved(favs, "messages", loaded.id)} onToggle={() => onToggleFav("messages", messageFavItem(loaded, branchSlug))} label="Save this message" />
          )}
        </div>
        <motion.h2 layoutId={`message-title-${current.id}`} className="article-title">{current.title}</motion.h2>
        {loading && (
          <>
            <div className="skeleton sk-line" aria-hidden="true" />
            <div className="skeleton sk-line short" aria-hidden="true" />
          </>
        )}
        {unavailable && (
          <div className="card empty-card">
            <p className="t-callout">This message isn't saved on this phone yet. Connect to the internet to read it.</p>
            <button type="button" className="button button-quiet notice-action" onClick={entry.refresh}>
              Try again
            </button>
          </div>
        )}
        {ready && (loaded.verse_text || loaded.reference_verse) && (
          <figure className="reading-verse">
            {loaded.verse_text && <blockquote>{loaded.verse_text}</blockquote>}
            {loaded.reference_verse && <figcaption>{loaded.reference_verse}</figcaption>}
          </figure>
        )}
        {ready && paragraphs.map((p, i) => (
          <p key={i} className="reading-para">{p}</p>
        ))}
      </article>
      {ready && (
        <div className="form-actions">
          <button type="button" className="button button-quiet" onClick={onShare}>
            <ShareNetwork size={18} /> {shareState ?? "Share this message"}
          </button>
        </div>
      )}
    </Page>
  );
}
