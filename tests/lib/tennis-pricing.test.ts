import { describe, expect, it } from "vitest";

import { TennisPriceKey as PrismaTennisPriceKey } from "@/generated/prisma/enums";
import {
  DEFAULT_TENNIS_PRICES,
  formatPrice,
  isHourly,
  mergeTennisPrices,
  shortPrice,
  TENNIS_PRICE_KEYS,
  tennisPriceList,
} from "@/lib/tennis-pricing";

describe("TENNIS_PRICE_KEYS", () => {
  // tennis-pricing.ts spells the keys out to stay importable from client code;
  // this keeps them in step with the database enum.
  it("matches the TennisPriceKey enum in prisma/schema.prisma", () => {
    expect([...TENNIS_PRICE_KEYS].sort()).toEqual(Object.values(PrismaTennisPriceKey).sort());
  });

  it("has a default for every position", () => {
    expect(Object.keys(DEFAULT_TENNIS_PRICES).sort()).toEqual([...TENNIS_PRICE_KEYS].sort());
  });
});

describe("isHourly", () => {
  it.each(["1 година", "1 година · 2 ракетки + 3 м'ячики", " 1 година "])("treats %j as hourly", (unit) => {
    expect(isHourly({ unit })).toBe(true);
  });

  it.each(["30 хвилин", "1,5 години", "1 годинах", "2 години", "сесія"])("doesn't treat %j as hourly", (unit) => {
    expect(isHourly({ unit })).toBe(false);
  });
});

describe("formatPrice / shortPrice", () => {
  it("writes whole hryvnias with the sign", () => {
    expect(formatPrice(400)).toBe("400 ₴");
    expect(formatPrice(1200)).toBe("1200 ₴");
  });

  it("adds /год for an hourly unit and quotes any other unit", () => {
    expect(shortPrice({ price: 400, unit: "1 година" })).toBe("400 ₴/год");
    expect(shortPrice({ price: 250, unit: "30 хвилин" })).toBe("250 ₴ (30 хвилин)");
  });
});

describe("mergeTennisPrices", () => {
  it("is the defaults when nothing is saved", () => {
    expect(mergeTennisPrices([])).toEqual(DEFAULT_TENNIS_PRICES);
  });

  it("puts saved rows over the defaults and keeps defaults for missing rows", () => {
    const saved = { key: "BALL_BASKET" as const, label: "Кошик м'ячів", price: 180, unit: "1 година", description: "Опис" };
    const prices = mergeTennisPrices([saved]);
    expect(prices.BALL_BASKET).toEqual({
      label: "Кошик м'ячів",
      price: 180,
      unit: "1 година",
      description: "Опис",
      labelEn: null,
      unitEn: "1 hour",
      descriptionEn: null,
    });
    expect(prices.COURT_RENTAL).toEqual(DEFAULT_TENNIS_PRICES.COURT_RENTAL);
  });

  it("keeps a saved English text over the shipped one", () => {
    const saved = { key: "BALL_BASKET" as const, ...DEFAULT_TENNIS_PRICES.BALL_BASKET, labelEn: "Basket of balls" };
    expect(mergeTennisPrices([saved]).BALL_BASKET.labelEn).toBe("Basket of balls");
  });

  it("doesn't change the shared defaults object", () => {
    mergeTennisPrices([{ key: "COURT_RENTAL", label: "x", price: 1, unit: "1 година", description: "x" }]);
    expect(DEFAULT_TENNIS_PRICES.COURT_RENTAL.price).toBe(400);
  });
});

describe("tennisPriceList", () => {
  it("lists the positions in page order with their keys", () => {
    expect(tennisPriceList(DEFAULT_TENNIS_PRICES).map((item) => item.key)).toEqual([...TENNIS_PRICE_KEYS]);
    expect(tennisPriceList(DEFAULT_TENNIS_PRICES)[0]).toMatchObject({ key: "COURT_RENTAL", price: 400 });
  });
});
