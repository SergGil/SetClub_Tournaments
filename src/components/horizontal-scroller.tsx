"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const DEFAULT_SCROLL_STEP_PX = 280;

/**
 * Horizontal scroller with edge fades + arrow buttons that fade/disable at
 * the start/end - plain CSS scroll-snap alone gives no visible cue that
 * there's more to see, and a mouse wheel scrolls the page vertically rather
 * than this row, so desktop visitors without a trackpad had no discoverable
 * way to see the rest. Shared shell for any horizontally-scrolling strip
 * (match result tiles, monthly activity bars, ...) - callers own the
 * item markup and widths, this only owns the scroll chrome.
 */
export function HorizontalScroller({
  children,
  scrollStepPx = DEFAULT_SCROLL_STEP_PX,
  className,
  initialScroll = "start",
}: {
  children: ReactNode;
  scrollStepPx?: number;
  className?: string;
  /** Which edge to land on before first paint - "end" for a strip whose most relevant item (e.g. the latest month) sits at the right. */
  initialScroll?: "start" | "end";
}) {
  const t = useT();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(initialScroll === "start");
  const [atEnd, setAtEnd] = useState(initialScroll === "end");

  function updateEdges() {
    const el = scrollerRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 0);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }

  // Runs once, before paint, so the scroller opens already at its far edge
  // instead of visibly jumping there after mount.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (el && initialScroll === "end") el.scrollLeft = el.scrollWidth;
    // oxlint-disable-next-line react/exhaustive-deps -- intentionally mount-only, not re-run if initialScroll ever changed
  }, []);

  // `atEnd`/`atStart` otherwise only update from the onScroll handler below,
  // which never fires if the content doesn't overflow in the first place
  // (nothing to scroll) or after the viewport is resized past the point
  // where it used to overflow - both left the right-edge fade/arrow stuck
  // showing "more content" when there wasn't any. Recomputed on every
  // render (cheap: just three reads off the ref) so it also catches content
  // arriving after mount, and again on window resize.
  useLayoutEffect(() => {
    updateEdges();
  });
  useLayoutEffect(() => {
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, []);

  function scrollByStep(direction: 1 | -1) {
    scrollerRef.current?.scrollBy({ left: direction * scrollStepPx, behavior: "smooth" });
  }

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        onScroll={updateEdges}
        className={cn("flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1", className)}
      >
        {children}
      </div>
      <div
        className={cn(
          "pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent transition-opacity",
          atStart ? "opacity-0" : "opacity-100",
        )}
      />
      <div
        className={cn(
          "pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent transition-opacity",
          atEnd ? "opacity-0" : "opacity-100",
        )}
      />
      {/* pointer-coarse:hidden - these exist for mouse users without a
          trackpad/wheel that scrolls sideways (see doc comment above); a
          touch screen already scrolls this strip by swipe, so on coarse
          pointers the buttons are pure redundant clutter that can also sit
          on top of the first/last card on a narrow phone. */}
      <button
        type="button"
        aria-label={t("Прокрутити ліворуч", "Scroll left")}
        onClick={() => scrollByStep(-1)}
        disabled={atStart}
        className="absolute top-1/2 left-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border bg-card shadow-sm transition-opacity hover:bg-muted disabled:pointer-events-none disabled:opacity-0 pointer-coarse:hidden"
      >
        <ChevronLeftIcon className="size-4" />
      </button>
      <button
        type="button"
        aria-label={t("Прокрутити праворуч", "Scroll right")}
        onClick={() => scrollByStep(1)}
        disabled={atEnd}
        className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border bg-card shadow-sm transition-opacity hover:bg-muted disabled:pointer-events-none disabled:opacity-0 pointer-coarse:hidden"
      >
        <ChevronRightIcon className="size-4" />
      </button>
    </div>
  );
}
