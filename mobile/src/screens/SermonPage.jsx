import { useState } from "react";
import { motion } from "motion/react";
import { Play } from "@phosphor-icons/react/dist/csr/Play";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import Page from "./Page.jsx";
import { openExternally, youtubeWatchUrl } from "../lib/links.js";
import { shareText } from "../lib/share.js";
import HeartButton from "../components/HeartButton.jsx";
import { isFaved, sermonFavItem } from "../lib/favourites.js";
import { formatDuration } from "../lib/events.js";
import { SermonThumb } from "../components/Marks.jsx";

const dayLabel = (iso) =>
  new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function SermonPage({ sermon, onBack, favs, onToggleFav, branchSlug = "" }) {
  const [shareState, setShareState] = useState(null);
  const onShare = async () => {
    const result = await shareText({
      title: sermon.title,
      text: [sermon.title, sermon.reference_verse, sermon.video_id ? youtubeWatchUrl(sermon.video_id) : ""]
        .filter(Boolean).join("\n"),
    });
    if (result === "copied" || result === "shared") {
      setShareState(result === "copied" ? "Copied" : "Shared");
      setTimeout(() => setShareState(null), 2000);
    }
  };

  return (
    <Page title="Sermon" onBack={onBack}>
      {sermon.video_id && (
        <button type="button" className="sermon-hero" onClick={() => openExternally(youtubeWatchUrl(sermon.video_id))}
          aria-label="Watch the sermon on YouTube">
          <SermonThumb videoId={sermon.video_id} size="large" live={sermon.is_live} />
        </button>
      )}
      <article className="sermon-article selectable">
        <div className="card-head">
          <p className={`t-overline${sermon.is_live ? " live-overline" : ""}`}>
            {[sermon.is_live ? "Live now" : "Sermon", formatDuration(sermon.duration)].filter(Boolean).join(" · ")}
          </p>
          <HeartButton active={isFaved(favs, "sermons", sermon.id)} onToggle={() => onToggleFav("sermons", sermonFavItem(sermon, branchSlug))} label="Save this sermon" />
        </div>
        <motion.h2 layoutId={`sermon-title-${sermon.id}`} className="article-title">{sermon.title}</motion.h2>
        <dl className="sermon-facts">
          {sermon.minister_name && <><dt>Preacher</dt><dd>{sermon.minister_name}</dd></>}
          <dt>Preached</dt><dd>{dayLabel(sermon.preached_at)}</dd>
          {sermon.reference_verse && <><dt>Reading</dt><dd>{sermon.reference_verse}</dd></>}
        </dl>
      </article>
      <div className="form-actions">
        {sermon.video_id ? (
          <button type="button" className="button button-primary" onClick={() => openExternally(youtubeWatchUrl(sermon.video_id))}>
            <Play size={20} weight="fill" /> Watch on YouTube
          </button>
        ) : (
          <p className="t-callout">No video is linked to this sermon yet.</p>
        )}
        {sermon.video_id && (
          <button type="button" className="button button-quiet" onClick={onShare}>
            <ShareNetwork size={18} /> {shareState ?? "Share the video"}
          </button>
        )}
      </div>
    </Page>
  );
}
