import { useEffect } from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import Crest, { DRAW } from "../components/Crest.jsx";

export const OPENING_FULL_MS = DRAW.done * 1000 + 450;
export const OPENING_REDUCED_MS = 500;

export default function Opening({ onDone }) {
  const reduced = useReducedMotionConfig();

  useEffect(() => {
    const ms = reduced ? OPENING_REDUCED_MS : OPENING_FULL_MS;
    const timer = setTimeout(onDone, ms);
    return () => clearTimeout(timer);
  }, [reduced, onDone]);

  return (
    <motion.div
      className="opening"
      onClick={onDone}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <Crest draw={!reduced} height={168} label="The crest of the Uniting Presbyterian Church in Zambia" />
      <p className="t-overline opening-word">Uniting Presbyterian Church in Zambia</p>
    </motion.div>
  );
}
