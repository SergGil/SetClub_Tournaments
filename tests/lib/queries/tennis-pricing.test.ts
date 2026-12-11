import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    tennisPrice: { findMany: vi.fn() },
    tennisPricingSettings: { findUnique: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/r2", () => ({ publicPhotoUrl: (key: string) => `https://photos.example.test/${key}` }));

import { getTennisPrices, getTennisPricing, TENNIS_PRICING_SETTINGS_ID } from "@/lib/queries/tennis-pricing";
import {
  DEFAULT_PRICING_IMAGE,
  DEFAULT_PRICING_INTRO,
  DEFAULT_PRICING_INTRO_EN,
  DEFAULT_TENNIS_PRICES,
} from "@/lib/tennis-pricing";

const COURT_ROW = {
  key: "COURT_RENTAL",
  label: "Оренда корту",
  price: 450,
  unit: "1 година",
  description: "Новий опис",
  updatedAt: new Date(),
};

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.tennisPrice.findMany.mockResolvedValue([]);
  prismaMock.tennisPricingSettings.findUnique.mockResolvedValue(null);
});

describe("getTennisPricing", () => {
  it("is the shipped page until a Tennis admin saves anything", async () => {
    expect(await getTennisPricing()).toEqual({
      intro: DEFAULT_PRICING_INTRO,
      introEn: DEFAULT_PRICING_INTRO_EN,
      prices: DEFAULT_TENNIS_PRICES,
      image: { kind: "default", url: DEFAULT_PRICING_IMAGE },
      // Nothing saved: the admin form's English fields start empty, the shipped English as placeholders.
      savedEn: {
        introEn: null,
        prices: {
          COURT_RENTAL: { labelEn: null, unitEn: null, descriptionEn: null },
          EQUIPMENT_RENTAL: { labelEn: null, unitEn: null, descriptionEn: null },
          BALL_BASKET: { labelEn: null, unitEn: null, descriptionEn: null },
          BALL_MACHINE: { labelEn: null, unitEn: null, descriptionEn: null },
        },
      },
    });
    expect(prismaMock.tennisPricingSettings.findUnique).toHaveBeenCalledWith({
      where: { id: TENNIS_PRICING_SETTINGS_ID },
    });
  });

  it("uses saved prices and intro, without leaking updatedAt into the price items", async () => {
    prismaMock.tennisPrice.findMany.mockResolvedValue([COURT_ROW]);
    prismaMock.tennisPricingSettings.findUnique.mockResolvedValue({
      id: TENNIS_PRICING_SETTINGS_ID,
      intro: "Новий вступ",
      introEn: null,
      imageKey: null,
      imageHidden: false,
    });
    const pricing = await getTennisPricing();
    expect(pricing.intro).toBe("Новий вступ");
    // A rewritten Ukrainian intro without English: the English page shows the Ukrainian one.
    expect(pricing.introEn).toBeNull();
    // English twins: the shipped one where the Ukrainian is still the shipped text.
    expect(pricing.prices.COURT_RENTAL).toEqual({
      label: "Оренда корту",
      price: 450,
      unit: "1 година",
      description: "Новий опис",
      labelEn: "Court rental",
      unitEn: "1 hour",
      descriptionEn: null,
    });
    expect(pricing.prices.BALL_BASKET).toEqual(DEFAULT_TENNIS_PRICES.BALL_BASKET);
  });

  it("serves an uploaded image from R2", async () => {
    prismaMock.tennisPricingSettings.findUnique.mockResolvedValue({
      id: TENNIS_PRICING_SETTINGS_ID,
      intro: DEFAULT_PRICING_INTRO,
      imageKey: "tennis-pricing/abc.webp",
      imageHidden: false,
    });
    expect((await getTennisPricing()).image).toEqual({
      kind: "custom",
      url: "https://photos.example.test/tennis-pricing/abc.webp",
      key: "tennis-pricing/abc.webp",
    });
  });

  it("shows no image when hidden, even if a key is somehow still stored", async () => {
    prismaMock.tennisPricingSettings.findUnique.mockResolvedValue({
      id: TENNIS_PRICING_SETTINGS_ID,
      intro: DEFAULT_PRICING_INTRO,
      imageKey: "tennis-pricing/abc.webp",
      imageHidden: true,
    });
    expect((await getTennisPricing()).image).toEqual({ kind: "hidden" });
  });
});

describe("getTennisPrices", () => {
  it("is just the merged prices", async () => {
    prismaMock.tennisPrice.findMany.mockResolvedValue([COURT_ROW]);
    const prices = await getTennisPrices();
    expect(prices.COURT_RENTAL.price).toBe(450);
    expect(prices.EQUIPMENT_RENTAL).toEqual(DEFAULT_TENNIS_PRICES.EQUIPMENT_RENTAL);
    expect(prismaMock.tennisPricingSettings.findUnique).not.toHaveBeenCalled();
  });
});
