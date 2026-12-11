// A bottom sheet that follows the finger (apple-design skill §2–§6): 1:1 drag, rubber-band
// at the top, momentum decides whether it closes, and it can be grabbed mid-flight.
// Events and announcements open their details in this (specs 10 and 14).
import { useEffect, useId, useRef } from "react";
import {
  AnimatePresence, motion, useDragControls, useMotionValue, useReducedMotionConfig, useTransform,
} from "motion/react";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { sheetShouldClose } from "../lib/gestures.js";
import { FADE, SPRING_SHEET } from "../lib/motion.js";
import { tap } from "../lib/device.js";

export default function Sheet({ open, onClose, title, titleLayoutId, initialFocusRef, children }) {
  const titleId = useId();
  const reduced = useReducedMotionConfig();
  const dragControls = useDragControls();
  const y = useMotionValue(0);
  const panel = useRef(null);
  const titleRef = useRef(null);
  const bodyRef = useRef(null);
  const pullStart = useRef(null);
  const height = () => panel.current?.offsetHeight || 600;
  // While the sheet slides in, y is "100%" (a string), so turn percentages into pixels first.
  const scrim = useTransform(y, (value) => {
    const px = typeof value === "string" ? (parseFloat(value) / 100) * height() : value;
    return Number.isFinite(px) ? 1 - Math.min(1, Math.max(0, px) / height()) : 1;
  });

  useEffect(() => {
    if (!open) return undefined;
    // Focus moves into the sheet, and back to whatever opened it when it closes.
    const opener = document.activeElement;
    const inerted = [];
    for (const el of document.querySelectorAll(".tabs-layer, .page")) {
      if (panel.current && el.contains(panel.current)) continue;
      if (!el.inert) {
        el.inert = true;
        inerted.push(el);
      }
    }
    const key = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const target = initialFocusRef?.current ?? titleRef.current ?? panel.current;
    target?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", key);
      for (const el of inerted) el.inert = false;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, onClose, initialFocusRef]);

  const startHeaderDrag = (event) => {
    if (reduced) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    dragControls.start(event);
  };

  const onBodyPointerDown = (event) => {
    if (reduced) return;
    if (bodyRef.current && bodyRef.current.scrollTop === 0) {
      pullStart.current = { y: event.clientY, started: false };
    } else {
      pullStart.current = null;
    }
  };

  const onBodyPointerMove = (event) => {
    if (reduced || !pullStart.current || pullStart.current.started) return;
    if ((bodyRef.current?.scrollTop ?? 0) > 0) {
      pullStart.current = null;
      return;
    }
    if (event.clientY - pullStart.current.y > 6) {
      pullStart.current.started = true;
      dragControls.start(event);
    }
  };

  const clearBodyPull = () => {
    pullStart.current = null;
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="sheet-layer" key="sheet">
          {/* The outer layer fades the dimming in and out; the inner one lightens as the sheet is dragged down. */}
          <motion.div className="sheet-scrim-fade" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FADE}>
            <motion.div className="sheet-scrim" style={{ opacity: scrim }} />
          </motion.div>
          <motion.section
            ref={panel}
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            style={{ y }}
            initial={reduced ? { opacity: 0 } : { y: "100%" }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "100%" }}
            transition={reduced ? FADE : SPRING_SHEET}
            drag={reduced ? false : "y"}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 1 }}
            dragMomentum={false}
            onDragEnd={(_, info) => {
              if (sheetShouldClose({ offset: info.offset.y, velocity: info.velocity.y, height: height() })) {
                tap();
                onClose();
              }
            }}
          >
            <div className="sheet-head" onPointerDown={startHeaderDrag}>
              <div className="sheet-grip" aria-hidden="true" />
              <div className="sheet-head-row">
                {titleLayoutId ? (
                  <motion.h2 ref={titleRef} id={titleId} tabIndex={-1} layoutId={titleLayoutId} className="t-title sheet-title">{title}</motion.h2>
                ) : (
                  <h2 ref={titleRef} id={titleId} tabIndex={-1} className="t-title sheet-title">{title}</h2>
                )}
                <button type="button" className="icon-button sheet-close" onClick={onClose} aria-label="Close">
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div
              ref={bodyRef}
              className="sheet-body selectable"
              onPointerDown={onBodyPointerDown}
              onPointerMove={onBodyPointerMove}
              onPointerUp={clearBodyPull}
              onPointerCancel={clearBodyPull}
            >
              {children}
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
