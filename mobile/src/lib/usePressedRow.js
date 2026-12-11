// Keeps a tapped row highlighted with --brand-wash until the sheet or page finishes opening.
import { useCallback, useEffect, useRef, useState } from "react";

export function usePressedRow(duration = 400) {
  const [pressedId, setPressedId] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const markPressed = useCallback((id) => {
    clearTimeout(timerRef.current);
    setPressedId(String(id));
    timerRef.current = setTimeout(() => setPressedId(null), duration);
  }, [duration]);

  return [pressedId, markPressed];
}
