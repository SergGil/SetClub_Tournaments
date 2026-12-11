"use client";

import { ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

// Ring geometry in SVG user units - the viewBox matches the button's 48px
// size, so a stroke width here is the same number of CSS pixels.
const SIZE = 48;
const STROKE = 2.5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Same threshold as the yellow-padel.com button this is modelled on. */
export const SHOW_AFTER_PX = 150;

/** How far down the page the visitor is, 0 (top) to 1 (bottom). */
function readScrollProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (max <= 0) return 0;
  return Math.min(1, Math.max(0, window.scrollY / max));
}

/**
 * Floating "back to top" button whose ring fills clockwise as the page
 * scrolls - the user liked the one on yellow-padel.com (a jQuery theme's
 * `.progress-wrap`), this is the same idea written for React. Fades in once
 * the visitor is SHOW_AFTER_PX down, and sits above MobileBottomNav on phone
 * widths (that bar is `sm:hidden`, so from sm: up it drops to the corner).
 *
 * The ring's stroke-dashoffset is written straight to the DOM on every
 * scroll instead of going through state - only the shown/hidden flip
 * re-renders. A ResizeObserver on <body> keeps the ring right when the page
 * grows without a scroll (LoadMore appending a page of results).
 */
export function ScrollProgressButton() {
  const t = useT();
  const ringRef = useRef<SVGCircleElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => {
      const progress = readScrollProgress();
      ringRef.current?.style.setProperty(
        "stroke-dashoffset",
        String(CIRCUMFERENCE * (1 - progress)),
      );
      setVisible(window.scrollY > SHOW_AFTER_PX);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(update);
    observer?.observe(document.body);

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, []);

  function scrollToTop() {
    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={t("Прокрутити нагору", "Scroll to top")}
      data-state={visible ? "visible" : "hidden"}
      className={cn(
        "fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 grid size-12 place-items-center rounded-full bg-background/80 text-primary shadow-md shadow-black/5 backdrop-blur-sm",
        "transition-[opacity,translate,visibility,background-color] duration-300 ease-out hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none",
        "sm:right-6 sm:bottom-6",
        visible
          ? "visible translate-y-0 opacity-100"
          : "invisible translate-y-5 opacity-0",
      )}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--border)"
          strokeWidth={1.5}
        />
        <circle
          ref={ringRef}
          data-progress-ring
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={STROKE}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE}
        />
      </svg>
      <ChevronUp className="relative size-5" strokeWidth={2.5} />
    </button>
  );
}
