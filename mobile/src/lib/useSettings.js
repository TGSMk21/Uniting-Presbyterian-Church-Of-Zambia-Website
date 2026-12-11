import { useCallback, useEffect, useState } from "react";
import { KEYS, getPrefs, readFlag, writeFlag } from "./storage.js";

export function applyReduceMotion(on, doc = globalThis.document) {
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.motion = on ? "reduce" : "";
  }
}

export function useReduceMotion() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    readFlag(getPrefs(), KEYS.reduceMotion).then((value) => {
      if (alive) setOn(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    applyReduceMotion(on);
  }, [on]);
  const set = useCallback((value) => {
    writeFlag(getPrefs(), KEYS.reduceMotion, value);
    applyReduceMotion(value);
    setOn(value);
  }, []);
  return [on, set];
}
