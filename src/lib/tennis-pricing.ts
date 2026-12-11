import type { Locale } from "@/lib/i18n/locale";
// No Prisma import on purpose: this file is shared with client components
// (the admin form), so the keys are spelled out here and the query layer
// checks they match the TennisPriceKey enum (tests/lib/tennis-pricing.test.ts).

/** The four positions of the tennis price list, in page order. */
export const TENNIS_PRICE_KEYS = ["COURT_RENTAL", "EQUIPMENT_RENTAL", "BALL_BASKET", "BALL_MACHINE"] as const;

export type TennisPriceKey = (typeof TENNIS_PRICE_KEYS)[number];

export type TennisPriceItem = {
  label: string;
  /** Whole hryvnias. */
  price: number;
  unit: string;
  description: string;
  /** English twins for the English version (docs/I18N.md) - empty falls back to the Ukrainian text. */
  labelEn?: string | null;
  unitEn?: string | null;
  descriptionEn?: string | null;
};

export type TennisPrices = Record<TennisPriceKey, TennisPriceItem>;

export type TennisPriceEnglish = Pick<TennisPriceItem, "labelEn" | "unitEn" | "descriptionEn">;

/**
 * The prices the site shipped with - what every page shows until a Tennis
 * admin saves /admin/pricing once, and per position after that for any row
 * that's still missing (docs/TENNIS_PRICING.md).
 */
export const DEFAULT_TENNIS_PRICES: TennisPrices = {
  COURT_RENTAL: {
    label: "Оренда корту",
    price: 400,
    unit: "1 година",
    description: "Гра на ґрунтовому корті клубу — без розбивки по днях тижня чи часу доби.",
    labelEn: "Court rental",
    unitEn: "1 hour",
    descriptionEn: "Play on the club's clay court — one price whatever the day of the week or time of day.",
  },
  EQUIPMENT_RENTAL: {
    label: "Прокат інвентаря",
    price: 200,
    unit: "1 година · 2 ракетки + 3 м'ячики",
    description: "Для тих, хто прийшов без власної ракетки.",
    labelEn: "Equipment rental",
    unitEn: "1 hour · 2 rackets + 3 balls",
    descriptionEn: "For those who came without a racket of their own.",
  },
  BALL_BASKET: {
    label: "Корзина м'ячів",
    price: 150,
    unit: "1 година",
    description: "Для самостійного відпрацювання ударів.",
    labelEn: "Ball basket",
    unitEn: "1 hour",
    descriptionEn: "For practising your strokes on your own.",
  },
  BALL_MACHINE: {
    label: "Тенісна пушка",
    price: 400,
    unit: "1 година · + корзина м'ячів",
    description: "Тренування подачі та ударів без партнера — за допомогою машини для подачі м'ячів.",
    labelEn: "Ball machine",
    unitEn: "1 hour · + ball basket",
    descriptionEn: "Practise serves and strokes without a partner, with a ball-feeding machine.",
  },
};

export const DEFAULT_PRICING_INTRO =
  "У клубі ґрунтові корти. Ціни фіксовані — без розбивки по годинах чи буднях/вихідних.";

export const DEFAULT_PRICING_INTRO_EN =
  "The club has clay courts. Prices are fixed — no peak hours and no weekday/weekend difference.";

/** A price's label/unit/description in the page's language. */
export function localizedPriceItem(item: TennisPriceItem, locale: Locale): TennisPriceItem {
  if (locale === "uk") return item;
  return {
    ...item,
    label: item.labelEn?.trim() || item.label,
    unit: item.unitEn?.trim() || item.unit,
    description: item.descriptionEn?.trim() || item.description,
  };
}

/** The designed price-list card bundled with the site (public/pricing/prices.jpg). */
export const DEFAULT_PRICING_IMAGE = "/pricing/prices.jpg";

/** "400 ₴" - no thousands separator, the same plain number the admin typed. */
export function formatPrice(price: number): string {
  return `${price} ₴`;
}

/**
 * Whether a position is priced per hour ("1 година", "1 година · ..."), which
 * is what lets the SEO description write "/год" and the homepage FAQ "за
 * годину". The unit is free text in the admin form, so anything else is quoted
 * as written instead of being called hourly.
 */
export function isHourly(item: Pick<TennisPriceItem, "unit">): boolean {
  return /^1 (година|hour)(?![\p{L}])/u.test(item.unit.trim());
}

/** "400 ₴/год", or "400 ₴ (30 хвилин)" for a unit that isn't one hour. */
export function shortPrice(item: Pick<TennisPriceItem, "price" | "unit">, locale: Locale = "uk"): string {
  if (!isHourly(item)) return `${formatPrice(item.price)} (${item.unit})`;
  return `${formatPrice(item.price)}/${locale === "en" ? "hour" : "год"}`;
}

/** Saved rows over the defaults - any position without a row keeps its default. */
export function mergeTennisPrices(rows: readonly ({ key: TennisPriceKey } & TennisPriceItem)[]): TennisPrices {
  const prices = { ...DEFAULT_TENNIS_PRICES };
  for (const { key, label, price, unit, description, labelEn, unitEn, descriptionEn } of rows) {
    const shipped = DEFAULT_TENNIS_PRICES[key];
    // An admin who edited only the Ukrainian text left the English empty: keep
    // the shipped English wherever the Ukrainian is still the shipped text.
    prices[key] = {
      label,
      price,
      unit,
      description,
      labelEn: labelEn || (label === shipped.label ? shipped.labelEn : null),
      unitEn: unitEn || (unit === shipped.unit ? shipped.unitEn : null),
      descriptionEn: descriptionEn || (description === shipped.description ? shipped.descriptionEn : null),
    };
  }
  return prices;
}

/** In page order, with each position's key. */
export function tennisPriceList(prices: TennisPrices): ({ key: TennisPriceKey } & TennisPriceItem)[] {
  return TENNIS_PRICE_KEYS.map((key) => ({ key, ...prices[key] }));
}
