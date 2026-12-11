"use client";

import { useImageFailed } from "@/Utilities/useImageFailed";

// Hides a broken photo rather than leaving an empty or broken image box (T13, Part E3).
export default function SafeImage({ className, wrapClassName, ...props }) {
  const { failed, ref, onError } = useImageFailed();
  if (failed || !props.src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img {...props} alt={props.alt ?? ""} className={className} ref={ref} onError={onError} />;
  if (wrapClassName) return <span className={wrapClassName}>{img}</span>;
  return img;
}
