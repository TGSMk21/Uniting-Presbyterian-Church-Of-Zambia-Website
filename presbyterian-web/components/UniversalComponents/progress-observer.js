'use client';
import { useEffect } from "react";

export function useProgressObserver() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const fill = entry.target;
            const width = fill.style.width;
            fill.style.width = "0%";
            setTimeout(() => { fill.style.width = width; }, 100);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.5 }
    );
    document.querySelectorAll(".project-progress-fill").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}
