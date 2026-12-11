"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SLOW_UPLOAD_MS, uploadStatusText } from "@/Utilities/uploadProgress.mjs";

// Tracks staged upload progress across media, sermon and photo uploads (T15, U-45):
// "Making the photo smaller" -> "Sending the file (2.1 MB)..." -> after 20 s "Still sending...".
export function useUploadStage() {
  const [state, setState] = useState({ stage: null, bytes: 0 });
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const beginResizing = useCallback(() => {
    clearTimer();
    setState({ stage: "resizing", bytes: 0 });
  }, [clearTimer]);

  const beginSending = useCallback((bytes = 0) => {
    clearTimer();
    setState({ stage: "sending", bytes });
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setState((prev) => (prev.stage === "sending" ? { ...prev, stage: "still_sending" } : prev));
    }, SLOW_UPLOAD_MS);
  }, [clearTimer]);

  const finish = useCallback(() => {
    clearTimer();
    setState({ stage: null, bytes: 0 });
  }, [clearTimer]);

  return {
    stage: state.stage,
    busy: state.stage !== null,
    message: uploadStatusText(state.stage, { bytes: state.bytes }),
    beginResizing,
    beginSending,
    finish,
  };
}
