import { useEffect, useState } from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { TextAa } from "@phosphor-icons/react/dist/csr/TextAa";
import Page from "./Page.jsx";
import Crest from "../components/Crest.jsx";
import { filterHymns, sortHymns } from "../lib/hymns.js";
import { useResource } from "../lib/useResource.js";
import { hymnCollectionsResource, hymnsResource } from "../lib/resources.js";
import { usePressedRow } from "../lib/usePressedRow.js";
import SavedNote from "../components/SavedNote.jsx";
import { getPrefs, readJSON, writeJSON } from "../lib/storage.js";
import { useKeepAwake } from "../lib/keepAwake.js";
import { SPRING_SNAPPY } from "../lib/motion.js";
import HeartButton from "../components/HeartButton.jsx";
import { hymnFavItem, isFaved } from "../lib/favourites.js";

const TEXT_SCALES = [0.9, 1, 1.15, 1.3];
const TEXT_SIZE_KEY = "upcz.textSize";

const COLLECTIONS = [
  { key: "tumbuka", label: "Tumbuka Hymns" },
  { key: "chewa", label: "Chewa Hymns" },
  { key: "english", label: "English Hymns" },
];

function countCaption(count) {
  if (typeof count !== "number") return "Tap to open";
  if (count === 0) return "No hymns yet";
  return count === 1 ? "1 hymn" : `${count} hymns`;
}

export default function HymnsTab({ onOpenCollection }) {
  const collections = useResource(hymnCollectionsResource());
  const reduced = useReducedMotionConfig();
  const counts = new Map((collections.data?.collections ?? []).map((c) => [c.collection, c.count]));

  return (
    <>
      <header className="screen-intro">
        <h1 className="t-display">Hymns</h1>
        <p className="t-callout screen-lede">The church's hymn collections. They download once and work offline.</p>
      </header>
      <SavedNote entry={collections} onRetry={collections.refresh} />
      {/* The three collections stand side by side like hymnbooks on a shelf. */}
      <div className="hymnal-shelf">
        {COLLECTIONS.map(({ key, label }) => {
          const count = counts.get(key);
          const caption = countCaption(count);
          return (
            <motion.button key={key} type="button" className="hymnal"
              whileTap={reduced ? undefined : { scale: 0.97 }} transition={SPRING_SNAPPY}
              onClick={() => onOpenCollection({ key, label, count })}
              aria-label={`${label}, ${caption.toLowerCase()}`}>
              <span className="hymnal-frame" aria-hidden="true">
                <span className="hymnal-seal"><Crest height={22} label="" /></span>
                <span className="hymnal-title">{label.replace(/ Hymns$/, "")}</span>
                <span className="hymnal-sub">Hymns</span>
                <span className="hymnal-count">{caption}</span>
              </span>
            </motion.button>
          );
        })}
      </div>
      <p className="t-callout shelf-note">Open a book to search by number or title. The words stay on your phone, so you can sing along without internet.</p>
    </>
  );
}

export function HymnCollectionPage({ collection, label, onBack, onOpenHymn }) {
  const reduced = useReducedMotionConfig();
  const [q, setQ] = useState("");
  const [pressedId, markPressed] = usePressedRow();
  const data = useResource(hymnsResource(collection));
  const allHymns = sortHymns(data.data?.hymns ?? []);
  const rows = filterHymns(allHymns, q);
  const loading = data.status === "loading" && !data.data;

  return (
    <Page title={label} onBack={onBack}>
      <label className="field search-field">
        <span className="search-box">
          <MagnifyingGlass size={18} aria-hidden="true" />
          <input className="input search-input" type="search" placeholder="Search by title or number"
            value={q} onChange={(event) => setQ(event.target.value)} aria-label={`Search ${label}`} />
        </span>
      </label>
      <SavedNote entry={data} onRetry={data.refresh} />
      {loading && <div className="card home-card skeleton sk-card" aria-hidden="true" />}
      {!loading && allHymns.length === 0 && (
        <div className="card empty-card">
          <p className="t-callout">No hymns in this collection yet.</p>
        </div>
      )}
      {!loading && allHymns.length > 0 && (
        <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16, ease: "easeOut" }}>
          {rows.length === 0 ? (
            <div className="card empty-card">
              <p className="t-callout">{`No hymns match “${q.trim()}”.`}</p>
            </div>
          ) : (
            <ul className="list">
              {rows.map((hymn) => (
                <li key={hymn.id}>
                  <button type="button" className="list-row" data-pressed={pressedId === String(hymn.id) || undefined}
                    onClick={() => { markPressed(hymn.id); onOpenHymn(hymn); }}>
                    <span className="hymn-number" aria-hidden="true">{hymn.number}</span>
                    <span className="grow">
                      <span className="row-title block">{hymn.title}</span>
                      <span className="t-caption block">{(hymn.verses ?? []).length} verse{(hymn.verses ?? []).length === 1 ? "" : "s"}{hymn.chorus ? " · chorus" : ""}</span>
                    </span>
                    <CaretRight size={18} className="chev" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </motion.div>
      )}
    </Page>
  );
}

export function HymnPage({ hymn, onBack, favs, onToggleFav, collectionLabel }) {
  const [prefs] = useState(() => getPrefs());
  const [sizeIndex, setSizeIndex] = useState(1);
  useEffect(() => {
    readJSON(prefs, TEXT_SIZE_KEY, 1).then((v) => {
      if (Number.isInteger(v)) setSizeIndex(Math.max(0, Math.min(TEXT_SCALES.length - 1, v)));
    });
  }, [prefs]);
  useKeepAwake(true);

  const changeSize = (delta) => {
    setSizeIndex((current) => {
      const next = Math.max(0, Math.min(TEXT_SCALES.length - 1, current + delta));
      writeJSON(prefs, TEXT_SIZE_KEY, next);
      return next;
    });
  };
  const scale = TEXT_SCALES[sizeIndex];

  return (
    <Page title={collectionLabel ? `${collectionLabel}, ${hymn.number}` : `Hymn ${hymn.number}`} onBack={onBack}>
      <div className="reader-tools">
        <span className="t-caption" aria-hidden="true"><TextAa size={16} /></span>
        <button type="button" className="icon-button text-size-button" aria-label="Smaller text" onClick={() => changeSize(-1)} disabled={sizeIndex === 0}>A−</button>
        <button type="button" className="icon-button text-size-button" aria-label="Larger text" onClick={() => changeSize(1)} disabled={sizeIndex === TEXT_SCALES.length - 1}>A+</button>
      </div>
      <article className="hymn-reader selectable" style={{ fontSize: `calc(1.25rem * ${scale})` }}>
        <header className="hymn-head">
          <span className="hymn-board" aria-hidden="true">{hymn.number}</span>
          <div className="hymn-head-text">
            {collectionLabel && <p className="t-overline">{collectionLabel}</p>}
            <h2 className="hymn-title">{hymn.title}</h2>
          </div>
          <HeartButton active={isFaved(favs, "hymns", hymn.id)} onToggle={() => onToggleFav("hymns", hymnFavItem(hymn, collectionLabel))} label="Save this hymn" />
        </header>
        {hymn.notes && <p className="t-caption hymn-notes">{hymn.notes}</p>}
        {(hymn.verses ?? []).map((verse, i) => (
          <div key={i}>
            <div className="hymn-verse">
              <span className="hymn-verse-number" aria-hidden="true">{i + 1}</span>
              <p>{verse}</p>
            </div>
            {/* The chorus is printed once, after the first verse, as hymnbooks do. */}
            {i === 0 && hymn.chorus && (
              <div className="hymn-chorus">
                <p className="t-overline">Chorus</p>
                <p>{hymn.chorus}</p>
              </div>
            )}
          </div>
        ))}
        {!(hymn.verses ?? []).length && hymn.chorus && (
          <div className="hymn-chorus">
            <p className="t-overline">Chorus</p>
            <p>{hymn.chorus}</p>
          </div>
        )}
      </article>
    </Page>
  );
}
