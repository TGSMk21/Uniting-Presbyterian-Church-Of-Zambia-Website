// The app's motion vocabulary (apple-design skill). Springs everywhere a finger can touch;
// critically damped by default, a little bounce only after a flick or a throw.

export const SPRING = { type: "spring", bounce: 0, duration: 0.38 };
export const SPRING_SNAPPY = { type: "spring", bounce: 0, duration: 0.26 };
export const SPRING_SHEET = { type: "spring", bounce: 0, duration: 0.36 };
export const SPRING_SHEET_FLICK = { type: "spring", bounce: 0.1, duration: 0.36 };
export const SPRING_TAB = { type: "spring", bounce: 0, duration: 0.28 };

// Reduced motion: the same change, as a short cross-fade with no movement.
export const FADE = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] };

// Tab change: quiet opacity cross-fade with no vertical shift.
export const TAB_ENTER = { initial: { opacity: 0 }, animate: { opacity: 1 } };
export const TAB_ENTER_TRANSITION = { duration: 0.14, ease: "easeOut" };
