"use client";

import { useState } from "react";

// Hides a broken photo rather than leaving an empty or broken image box (T13, Part E3).
export default function SafeImage({ className, wrapClassName, ...props }) {
  const [hidden, setHidden] = useState(false);
  if (hidden || !props.src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img {...props} alt={props.alt ?? ""} className={className} onError={() => setHidden(true)} />;
  if (wrapClassName) return <span className={wrapClassName}>{img}</span>;
  return img;
}
