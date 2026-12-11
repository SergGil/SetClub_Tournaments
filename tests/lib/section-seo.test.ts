import { describe, expect, it } from "vitest";

import { PUBLIC_SECTIONS } from "@/lib/home-about";
import {
  DEFAULT_SHARE_IMAGE,
  pricingSeoDescription,
  sectionPageMetadata,
  sectionSeo,
  SECTION_SEO,
  SECTION_SEO_EN,
} from "@/lib/section-seo";
import { SITE_NAME } from "@/lib/site";
import { TENNIS_COACHES } from "@/lib/tennis-coaches";
import { DEFAULT_TENNIS_PRICES, TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";
import type { TennisPrices } from "@/lib/tennis-pricing";

const sections = Object.entries(SECTION_SEO).map(([key, seo]) => ({ key, ...seo }));
const englishSections = Object.entries(SECTION_SEO_EN).map(([key, seo]) => ({ key, ...seo }));

describe("SECTION_SEO", () => {
  // Google cuts titles off around 60-65 characters and descriptions around 160.
  it.each(sections)("$key: title fits with the brand, description fits too", ({ title, description }) => {
    const fullTitle = `${title} · ${SITE_NAME}`;
    expect(fullTitle.length).toBeGreaterThanOrEqual(10);
    expect(fullTitle.length).toBeLessThanOrEqual(65);
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("names the town in every title - that's what local searches contain", () => {
    for (const { title } of sections) expect(title).toMatch(/Південн/);
  });

  it("has a different title and description on every page", () => {
    expect(new Set(sections.map((s) => s.title)).size).toBe(sections.length);
    expect(new Set(sections.map((s) => s.description)).size).toBe(sections.length);
  });

  it("only describes pages that are listed as public sections", () => {
    const publicPaths = PUBLIC_SECTIONS.map((section) => section.path);
    for (const { path } of sections) expect(publicPaths).toContain(path);
  });

  it("names every coach on the coaches page", () => {
    for (const coach of TENNIS_COACHES) expect(SECTION_SEO.coaches.description).toContain(coach.name);
  });
});

describe("sectionPageMetadata", () => {
  const metadata = sectionPageMetadata(SECTION_SEO.pricing);

  it("sets the title (the layout adds the brand), description and canonical", () => {
    expect(metadata.title).toBe("Оренда тенісного корту в Південному — ціни");
    expect(metadata.description).toBe(SECTION_SEO.pricing.description);
    expect(metadata.alternates).toEqual({
      canonical: "/tennis/pricing",
      languages: { uk: "/tennis/pricing", en: "/en/tennis/pricing", "x-default": "/tennis/pricing" },
    });
  });

  // Next merges metadata shallowly, so a page's openGraph replaces the
  // layout's whole object - site name, locale and image must be restated.
  it("restates the full link preview, not just the title", () => {
    expect(metadata.openGraph).toMatchObject({
      siteName: SITE_NAME,
      locale: "uk_UA",
      url: "/tennis/pricing",
      title: `Оренда тенісного корту в Південному — ціни · ${SITE_NAME}`,
      description: SECTION_SEO.pricing.description,
      images: [DEFAULT_SHARE_IMAGE],
    });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", images: [DEFAULT_SHARE_IMAGE.url] });
  });

  it("points the English page's canonical and link preview at /en, with the same language pair", () => {
    const english = sectionPageMetadata(sectionSeo("pricing", "en"), "en");
    expect(english.title).toBe("Tennis court rental in Pivdenne — prices");
    expect(english.alternates).toEqual({
      canonical: "/en/tennis/pricing",
      languages: { uk: "/tennis/pricing", en: "/en/tennis/pricing", "x-default": "/tennis/pricing" },
    });
    expect(english.openGraph).toMatchObject({ locale: "en_GB", url: "/en/tennis/pricing" });
  });
});

describe("SECTION_SEO_EN", () => {
  it.each(englishSections)("$key: title fits with the brand, description fits too", ({ title, description }) => {
    const fullTitle = `${title} · ${SITE_NAME}`;
    expect(fullTitle.length).toBeLessThanOrEqual(65);
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("describes the same pages as the Ukrainian set, in English", () => {
    expect(Object.keys(SECTION_SEO_EN)).toEqual(Object.keys(SECTION_SEO));
    for (const { key, path, title, description } of englishSections) {
      expect(path).toBe(SECTION_SEO[key as keyof typeof SECTION_SEO].path);
      expect(title).toMatch(/Pivdenne/);
      expect(`${title} ${description}`).not.toMatch(/[а-яіїєґ]/i);
    }
  });

  it("names every coach in Latin letters", () => {
    for (const coach of TENNIS_COACHES) expect(SECTION_SEO_EN.coaches.description).toContain(coach.nameEn);
  });
});

describe("pricingSeoDescription", () => {
  function withPrice(key: keyof TennisPrices, change: Partial<TennisPrices[keyof TennisPrices]>): TennisPrices {
    return { ...DEFAULT_TENNIS_PRICES, [key]: { ...DEFAULT_TENNIS_PRICES[key], ...change } };
  }

  it("is what SECTION_SEO.pricing says with the shipped prices", () => {
    expect(pricingSeoDescription(DEFAULT_TENNIS_PRICES)).toBe(SECTION_SEO.pricing.description);
    expect(SECTION_SEO.pricing.description).toContain("Оренда ґрунтового корту — 400 ₴/год");
  });

  it("quotes the prices it's given (an admin edits them at /admin/pricing)", () => {
    expect(pricingSeoDescription(withPrice("BALL_BASKET", { price: 175 }))).toContain("корзина м'ячів — 175 ₴/год");
  });

  it('writes "/год" only for an hourly unit', () => {
    const description = pricingSeoDescription(withPrice("BALL_MACHINE", { price: 300, unit: "30 хвилин" }));
    expect(description).toContain("тенісна пушка — 300 ₴ (30 хвилин)");
  });

  // Google cuts descriptions off around 160 characters.
  it("still fits 160 characters when every price grows to four digits", () => {
    const prices = { ...DEFAULT_TENNIS_PRICES };
    for (const key of TENNIS_PRICE_KEYS) prices[key] = { ...prices[key], price: 1_000 };
    expect(pricingSeoDescription(prices).length).toBeLessThanOrEqual(160);
  });
});
