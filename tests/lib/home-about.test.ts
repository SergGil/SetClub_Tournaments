import { describe, expect, it } from "vitest";

import {
  buildHomeFaq,
  HOME_DESCRIPTION,
  HOME_INTRO,
  HOME_TITLE,
  isExternalHref,
  PUBLIC_SECTIONS,
} from "@/lib/home-about";
import { SITE_NAME, SOCIAL_PROFILES } from "@/lib/site";
import { DEFAULT_TENNIS_PRICES } from "@/lib/tennis-pricing";
import type { TennisPrices } from "@/lib/tennis-pricing";

const HOME_FAQ = buildHomeFaq(DEFAULT_TENNIS_PRICES);

// The homepage copy is written to an answer-engine contract (docs/SEO.md,
// "AI-готовність"): a scanner like sagbot.app only counts a paragraph as a
// quotable answer when it is 1-2 sentences and 40-320 characters. These
// tests keep a later copy edit from silently breaking that.
function sentenceCount(text: string): number {
  return text.split(/[.!?](?:\s|$)/).filter((part) => part.trim().length > 0).length;
}

describe("HOME_TITLE", () => {
  it("is 10-65 characters and starts with the entity name", () => {
    expect(HOME_TITLE.length).toBeGreaterThanOrEqual(10);
    expect(HOME_TITLE.length).toBeLessThanOrEqual(65);
    expect(HOME_TITLE.startsWith(SITE_NAME)).toBe(true);
  });
});

// Google cuts descriptions off around 160 characters - past that it shows "...".
describe("HOME_DESCRIPTION", () => {
  it("is 70-160 characters and starts with the entity name", () => {
    expect(HOME_DESCRIPTION.length).toBeGreaterThanOrEqual(70);
    expect(HOME_DESCRIPTION.length).toBeLessThanOrEqual(160);
    expect(HOME_DESCRIPTION.startsWith(SITE_NAME)).toBe(true);
  });
});

describe("answer paragraphs", () => {
  const paragraphs = [
    { name: "intro", text: HOME_INTRO },
    ...HOME_FAQ.map((item) => ({ name: item.question, text: item.answer })),
  ];

  it.each(paragraphs)("$name: 40-320 characters, at most 2 sentences", ({ text }) => {
    expect(text.length).toBeGreaterThanOrEqual(40);
    expect(text.length).toBeLessThanOrEqual(320);
    expect(sentenceCount(text)).toBeLessThanOrEqual(2);
  });

  it("avoids abbreviations a naive sentence splitter would count as sentence ends", () => {
    for (const { text } of paragraphs) {
      expect(text).not.toMatch(/(^|\s)(м|обл|вул)\.\s/);
    }
  });

  it("has unique questions", () => {
    const questions = HOME_FAQ.map((item) => item.question);
    expect(new Set(questions).size).toBe(questions.length);
  });
});

describe("PUBLIC_SECTIONS", () => {
  it("covers every page a homepage answer links to", () => {
    const paths = new Set(PUBLIC_SECTIONS.map((section) => section.path));
    for (const item of HOME_FAQ) {
      if (item.link && !isExternalHref(item.link.href)) expect(paths).toContain(item.link.href);
    }
  });

  it("only links out to the club's own profiles", () => {
    const profileUrls = SOCIAL_PROFILES.map((profile) => profile.url);
    for (const item of HOME_FAQ) {
      if (item.link && isExternalHref(item.link.href)) expect(profileUrls).toContain(item.link.href);
    }
  });

  it("never lists admin-only, auth or API paths", () => {
    for (const { path } of PUBLIC_SECTIONS) {
      expect(path).not.toMatch(/^\/(padel|admin|api|login)(\/|$)/);
    }
  });
});

describe("buildHomeFaq", () => {
  function priceAnswer(prices: TennisPrices): string {
    const item = buildHomeFaq(prices).find((faq) => faq.link?.href === "/tennis/pricing");
    if (!item) throw new Error("no pricing answer");
    return item.answer;
  }

  it("quotes the court and equipment prices it's given (an admin edits them at /admin/pricing)", () => {
    const answer = priceAnswer({
      ...DEFAULT_TENNIS_PRICES,
      COURT_RENTAL: { ...DEFAULT_TENNIS_PRICES.COURT_RENTAL, price: 450 },
      EQUIPMENT_RENTAL: { ...DEFAULT_TENNIS_PRICES.EQUIPMENT_RENTAL, price: 250 },
    });
    expect(answer).toContain("Година гри на ґрунтовому корті коштує 450 ₴");
    expect(answer).toContain("Прокат інвентаря — 250 ₴ за годину.");
  });

  it("quotes a unit that isn't one hour as written, instead of calling the price hourly", () => {
    const answer = priceAnswer({
      ...DEFAULT_TENNIS_PRICES,
      COURT_RENTAL: { ...DEFAULT_TENNIS_PRICES.COURT_RENTAL, price: 600, unit: "1,5 години" },
    });
    expect(answer).toContain("Оренда ґрунтового корту коштує 600 ₴ (1,5 години)");
    expect(answer).not.toContain("Година гри");
  });

  it("stays a quotable answer with four-digit prices", () => {
    const answer = priceAnswer({
      ...DEFAULT_TENNIS_PRICES,
      COURT_RENTAL: { ...DEFAULT_TENNIS_PRICES.COURT_RENTAL, price: 12_000 },
      EQUIPMENT_RENTAL: { ...DEFAULT_TENNIS_PRICES.EQUIPMENT_RENTAL, price: 1_500 },
    });
    expect(answer.length).toBeLessThanOrEqual(320);
    expect(sentenceCount(answer)).toBeLessThanOrEqual(2);
  });
});
