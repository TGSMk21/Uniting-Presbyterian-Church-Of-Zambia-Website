"use client";

import { useEffect, useRef } from "react";

const ARROW_KEYS = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Home", "End", "PageUp", "PageDown",
]);

// Wraps a GET filter/sort form so changes apply themselves without an Apply/Show button
// (T15, U-38, Decision 5):
// - a <select> submits on change, but never while moving through options with keyboard arrows;
//   it submits once the user presses Enter or leaves the select;
// - a text or search input submits 500 ms after typing stops, or immediately on Enter;
// - a <noscript> submit button stays for browsers without JavaScript;
// - all filter state remains in the URL via the GET form.
export default function AutoSubmit({
  action,
  className,
  role,
  submitLabel = "Update list",
  children,
}) {
  const timerRef = useRef(null);
  const keyboardSelectRef = useRef(false);
  const pendingSelectChangeRef = useRef(false);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const submitForm = (form) => {
    if (!form) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    form.requestSubmit();
  };

  const onPointerDown = (event) => {
    if (event.target?.tagName === "SELECT") {
      keyboardSelectRef.current = false;
    }
  };

  const onKeyDown = (event) => {
    const { target, key } = event;
    if (target?.tagName === "SELECT") {
      if (ARROW_KEYS.has(key)) {
        keyboardSelectRef.current = true;
      } else if (key === "Enter") {
        keyboardSelectRef.current = false;
        if (pendingSelectChangeRef.current) {
          pendingSelectChangeRef.current = false;
          event.preventDefault();
          submitForm(event.currentTarget);
        }
      } else if (key === "Escape") {
        keyboardSelectRef.current = false;
        pendingSelectChangeRef.current = false;
      }
    } else if (target?.tagName === "INPUT" && key === "Enter") {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const onChange = (event) => {
    const { target } = event;
    if (target?.tagName !== "SELECT") return;
    if (keyboardSelectRef.current) {
      pendingSelectChangeRef.current = true;
      return;
    }
    submitForm(event.currentTarget);
  };

  const onBlurCapture = (event) => {
    const { target } = event;
    if (target?.tagName !== "SELECT") return;
    keyboardSelectRef.current = false;
    if (pendingSelectChangeRef.current) {
      pendingSelectChangeRef.current = false;
      submitForm(event.currentTarget);
    }
  };

  const onInput = (event) => {
    const { target } = event;
    if (target?.tagName !== "INPUT") return;
    if (target.type !== "search" && target.type !== "text") return;
    const form = event.currentTarget;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      submitForm(form);
    }, 500);
  };

  const onSubmit = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    keyboardSelectRef.current = false;
    pendingSelectChangeRef.current = false;
  };

  return (
    <form
      method="get"
      action={action}
      className={className}
      role={role}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onChange={onChange}
      onBlurCapture={onBlurCapture}
      onInput={onInput}
      onSubmit={onSubmit}
    >
      {children}
      <noscript>
        <button type="submit" className="dash-quiet-button">{submitLabel}</button>
      </noscript>
    </form>
  );
}
