import { useState } from "react";
import { motion } from "motion/react";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import Page from "./Page.jsx";
import { shareText } from "../lib/share.js";
import HeartButton from "../components/HeartButton.jsx";
import { isFaved, messageFavItem } from "../lib/favourites.js";

export default function MessagePage({ message, onBack, favs, onToggleFav, branchSlug = "" }) {
  const [shared, setShared] = useState(false);
  const paragraphs = message.message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const onShare = async () => {
    const result = await shareText({
      title: message.title,
      text: [message.title, message.reference_verse, message.message].filter(Boolean).join("\n\n"),
    });
    if (result === "copied" || result === "shared") {
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    }
  };

  return (
    <Page title="Daily message" onBack={onBack}>
      <article className="reading selectable">
        <div className="card-head">
          <p className="t-overline">
            Daily message{message.date ? ` · ${new Date(`${String(message.date).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}
          </p>
          <HeartButton active={isFaved(favs, "messages", message.id)} onToggle={() => onToggleFav("messages", messageFavItem(message, branchSlug))} label="Save this message" />
        </div>
        <motion.h2 layoutId={`message-title-${message.id}`} className="article-title">{message.title}</motion.h2>
        {(message.verse_text || message.reference_verse) && (
          <figure className="reading-verse">
            {message.verse_text && <blockquote>{message.verse_text}</blockquote>}
            {message.reference_verse && <figcaption>{message.reference_verse}</figcaption>}
          </figure>
        )}
        {paragraphs.map((p, i) => (
          <p key={i} className="reading-para">{p}</p>
        ))}
      </article>
      <div className="form-actions">
        <button type="button" className="button button-quiet" onClick={onShare}>
          <ShareNetwork size={18} /> {shared ? "Copied" : "Share this message"}
        </button>
      </div>
    </Page>
  );
}
