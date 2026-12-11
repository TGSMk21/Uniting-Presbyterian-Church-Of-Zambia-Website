// A page opened on top of the tabs (profile, settings, favourites). It slides in from the
// right and leaves the same way (apple-design §7: enter and exit along the same path).
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { ArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { FADE, SPRING } from "../lib/motion.js";

export default function Page({ title, onBack, children }) {
  const reduced = useReducedMotionConfig();
  const titleRef = useRef(null);
  // Capture the opener before commit, while .tabs-layer is not yet inert.
  const [opener] = useState(() => (typeof document !== "undefined" ? document.activeElement : null));

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement) {
        requestAnimationFrame(() => {
          if (opener.isConnected) opener.focus({ preventScroll: true });
        });
      }
    };
  }, [opener]);

  return (
    <motion.section
      className="page"
      aria-label={title}
      initial={reduced ? { opacity: 0 } : { x: "100%" }}
      animate={reduced ? { opacity: 1 } : { x: 0 }}
      exit={reduced ? { opacity: 0 } : { x: "100%" }}
      transition={reduced ? FADE : SPRING}
    >
      <header className="page-bar">
        <button type="button" className="icon-button" onClick={onBack} aria-label="Back">
          <ArrowLeft size={24} />
        </button>
        <h1 ref={titleRef} tabIndex={-1} className="page-bar-title">{title}</h1>
      </header>
      <div className="page-body">{children}</div>
    </motion.section>
  );
}
