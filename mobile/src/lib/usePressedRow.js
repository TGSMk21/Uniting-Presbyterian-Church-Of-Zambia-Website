// Keeps a tapped row highlighted with --brand-wash while its sheet or page opens, then clears it.
// The timer lives in an effect keyed on the press, not in a ref: opening a sheet can suspend the
// tab tree for a moment, which runs effect cleanups. A ref timer would be cancelled then and the
// row would stay highlighted; an effect simply re-arms when the tree comes back.
import { useCallback, useEffect, useState } from "react";

export function usePressedRow(duration = 400) {
  const [press, setPress] = useState(null);

  useEffect(() => {
    if (!press) return undefined;
    const timer = setTimeout(() => setPress(null), duration);
    return () => clearTimeout(timer);
  }, [press, duration]);

  const markPressed = useCallback((id) => {
    setPress({ id: String(id) });
  }, []);

  return [press ? press.id : null, markPressed];
}
