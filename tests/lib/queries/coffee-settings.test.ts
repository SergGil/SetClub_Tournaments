import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({ prismaMock: { coffeePageSettings: { findUnique: vi.fn() } } }));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

import { COFFEE_PAGE_SETTINGS_ID, getCoffeePageSettings } from "@/lib/queries/coffee-settings";

beforeEach(() => vi.clearAllMocks());

describe("getCoffeePageSettings", () => {
  it("falls back to the original hardcoded copy until an admin saves once", async () => {
    prismaMock.coffeePageSettings.findUnique.mockResolvedValueOnce(null);
    const settings = await getCoffeePageSettings();
    expect(prismaMock.coffeePageSettings.findUnique).toHaveBeenCalledWith({ where: { id: COFFEE_PAGE_SETTINGS_ID } });
    expect(settings.heroTitle).toBe("Меню");
    expect(settings.heroSubtitle).toContain("кава");
  });

  it("returns the saved values when the row exists", async () => {
    prismaMock.coffeePageSettings.findUnique.mockResolvedValueOnce({
      heroTitle: "Кав'ярня",
      heroSubtitle: "Тут смачно",
    });
    // Edited Ukrainian text, no English saved: no English (the page shows the Ukrainian text).
    expect(await getCoffeePageSettings()).toEqual({
      heroTitle: "Кав'ярня",
      heroSubtitle: "Тут смачно",
      heroTitleEn: null,
      heroSubtitleEn: null,
      savedEn: { heroTitleEn: null, heroSubtitleEn: null },
    });
  });

  it("returns the admin's English text for /en", async () => {
    prismaMock.coffeePageSettings.findUnique.mockResolvedValueOnce({
      heroTitle: "Кав'ярня",
      heroSubtitle: "Тут смачно",
      heroTitleEn: "Café",
      heroSubtitleEn: "Tasty here",
    });
    const settings = await getCoffeePageSettings();
    expect(settings.heroTitleEn).toBe("Café");
    expect(settings.heroSubtitleEn).toBe("Tasty here");
  });

  it("ships English copy alongside the default Ukrainian copy", async () => {
    prismaMock.coffeePageSettings.findUnique.mockResolvedValueOnce(null);
    const settings = await getCoffeePageSettings();
    expect(settings.heroTitleEn).toBe("Menu");
    expect(settings.heroSubtitleEn).toContain("matcha");
    // The admin form edits only what was saved, so saving it never pins the shipped English.
    expect(settings.savedEn).toEqual({ heroTitleEn: null, heroSubtitleEn: null });
  });
});
