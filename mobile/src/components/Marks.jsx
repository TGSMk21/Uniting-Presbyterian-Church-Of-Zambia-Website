// Small shared marks: the crest pressed into a panel like a blind-stamped book cover, the
// date stamp used beside events, and a sermon's video picture.
import { useState } from "react";
import { Play } from "@phosphor-icons/react/dist/csr/Play";
import { CREST_SIZE, CROSS, NAVY, RED } from "./crestPaths.js";

/** The crest's outline in one flat tone, for pressing into a navy panel. Decorative only. */
export function CrestEmboss({ className = "" }) {
  return (
    <svg className={`crest-emboss ${className}`.trim()} viewBox={`0 0 ${CREST_SIZE.width} ${CREST_SIZE.height}`}
      aria-hidden="true" focusable="false">
      {[...NAVY, ...RED, ...CROSS].map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

const MONTH = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { month: "short" });

/** "17 / Dec" as a little printed stamp. `tone` is "today", "past" or nothing. */
export function DateStamp({ iso, tone }) {
  const date = String(iso ?? "").slice(0, 10);
  if (!date) return null;
  return (
    <span className="date-stamp" data-tone={tone || undefined} aria-hidden="true">
      <span className="date-stamp-day">{Number(date.slice(8, 10))}</span>
      <span className="date-stamp-month">{MONTH(date)}</span>
    </span>
  );
}

export function youtubeThumb(videoId) {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
}

/** A sermon's YouTube picture, with a plain navy panel when there's none or it can't load. */
export function SermonThumb({ videoId, size = "small", live = false }) {
  const [failed, setFailed] = useState(false);
  const show = videoId && !failed;
  return (
    <span className={`thumb thumb-${size}`} aria-hidden="true">
      {show ? (
        <img src={youtubeThumb(videoId)} alt="" loading="lazy" decoding="async"
          onError={() => setFailed(true)} />
      ) : (
        <CrestEmboss className="thumb-emboss" />
      )}
      <span className="thumb-play"><Play size={size === "large" ? 22 : 12} weight="fill" /></span>
      {live && <span className="thumb-live">Live</span>}
    </span>
  );
}
