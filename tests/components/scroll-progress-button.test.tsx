// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SHOW_AFTER_PX,
  ScrollProgressButton,
} from "@/components/scroll-progress-button";

// jsdom never lays anything out, so the page's scroll geometry has to be
// faked: a 3000px-tall document in a 1000px viewport -> 2000px of scroll.
function setPage({
  scrollY,
  scrollHeight = 3000,
  innerHeight = 1000,
}: {
  scrollY: number;
  scrollHeight?: number;
  innerHeight?: number;
}) {
  Object.defineProperty(window, "scrollY", { configurable: true, value: scrollY });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight });
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
}

function scrollTo(scrollY: number) {
  setPage({ scrollY });
  fireEvent.scroll(window);
}

function button() {
  return screen.getByRole("button", { name: "Прокрутити нагору" });
}

/** How much of the ring is filled, 0 to 1, read back from its dash offset. */
function ringFill(container: HTMLElement): number {
  const ring = container.querySelector<SVGCircleElement>("[data-progress-ring]");
  if (!ring) throw new Error("progress ring not rendered");
  const circumference = Number(ring.getAttribute("stroke-dasharray"));
  return 1 - Number(ring.style.strokeDashoffset) / circumference;
}

const scrollToMock = vi.fn();

beforeEach(() => {
  scrollToMock.mockClear();
  window.scrollTo = scrollToMock;
  setPage({ scrollY: 0 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ScrollProgressButton", () => {
  it("starts hidden with an empty ring at the top of the page", () => {
    const { container } = render(<ScrollProgressButton />);

    expect(button()).toHaveAttribute("data-state", "hidden");
    expect(ringFill(container)).toBeCloseTo(0);
  });

  it(`shows only once the page is scrolled past ${SHOW_AFTER_PX}px`, () => {
    render(<ScrollProgressButton />);

    scrollTo(SHOW_AFTER_PX);
    expect(button()).toHaveAttribute("data-state", "hidden");

    scrollTo(SHOW_AFTER_PX + 1);
    expect(button()).toHaveAttribute("data-state", "visible");

    scrollTo(0);
    expect(button()).toHaveAttribute("data-state", "hidden");
  });

  it("fills the ring in proportion to how far down the page is", () => {
    const { container } = render(<ScrollProgressButton />);

    scrollTo(500);
    expect(ringFill(container)).toBeCloseTo(0.25);

    scrollTo(2000);
    expect(ringFill(container)).toBeCloseTo(1);
  });

  it("picks up the position the page already had on mount (e.g. a restored scroll)", () => {
    setPage({ scrollY: 1000 });
    const { container } = render(<ScrollProgressButton />);

    expect(button()).toHaveAttribute("data-state", "visible");
    expect(ringFill(container)).toBeCloseTo(0.5);
  });

  it("keeps the ring empty on a page too short to scroll, not NaN", () => {
    setPage({ scrollY: 0, scrollHeight: 800, innerHeight: 1000 });
    const { container } = render(<ScrollProgressButton />);

    expect(ringFill(container)).toBeCloseTo(0);
  });

  it("smooth-scrolls back to the top on click", () => {
    render(<ScrollProgressButton />);
    scrollTo(1200);

    fireEvent.click(button());

    expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("jumps instead of smooth-scrolling when the visitor prefers reduced motion", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query === "(prefers-reduced-motion: reduce)" })),
    );
    render(<ScrollProgressButton />);
    scrollTo(1200);

    fireEvent.click(button());

    expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("stops listening to scroll once unmounted", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<ScrollProgressButton />);

    unmount();

    expect(removeSpy).toHaveBeenCalledWith("scroll", expect.any(Function));
    removeSpy.mockRestore();
  });
});
