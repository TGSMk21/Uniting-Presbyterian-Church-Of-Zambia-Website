"use client";

import { useCallback, useState } from "react";

// A photo that fails to load is hidden rather than shown as a broken box. The pages are
// rendered on the server, so a broken photo can fail before React attaches onError and
// that error is never seen: the ref callback also checks an image that has already
// finished loading with nothing to show.
export function useImageFailed() {
  const [failed, setFailed] = useState(false);
  const ref = useCallback((img) => {
    if (img && img.complete && img.naturalWidth === 0 && img.getAttribute("src")) setFailed(true);
  }, []);
  const onError = useCallback(() => setFailed(true), []);
  return { failed, ref, onError };
}
