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
};

export type TennisPrices = Record<TennisPriceKey, TennisPriceItem>;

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
  },
  EQUIPMENT_RENTAL: {
    label: "Прокат інвентаря",
    price: 200,
    unit: "1 година · 2 ракетки + 3 м'ячики",
    description: "Для тих, хто прийшов без власної ракетки.",
  },
  BALL_BASKET: {
    label: "Корзина м'ячів",
    price: 150,
    unit: "1 година",
    description: "Для самостійного відпрацювання ударів.",
  },
  BALL_MACHINE: {
    label: "Тенісна пушка",
    price: 400,
    unit: "1 година · + корзина м'ячів",
    description: "Тренування подачі та ударів без партнера — за допомогою машини для подачі м'ячів.",
  },
};

export const DEFAULT_PRICING_INTRO =
  "У клубі ґрунтові корти. Ціни фіксовані — без розбивки по годинах чи буднях/вихідних.";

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
  return /^1 година(?![\p{L}])/u.test(item.unit.trim());
}

/** "400 ₴/год", or "400 ₴ (30 хвилин)" for a unit that isn't one hour. */
export function shortPrice(item: Pick<TennisPriceItem, "price" | "unit">): string {
  return isHourly(item) ? `${formatPrice(item.price)}/год` : `${formatPrice(item.price)} (${item.unit})`;
}

/** Saved rows over the defaults - any position without a row keeps its default. */
export function mergeTennisPrices(rows: readonly ({ key: TennisPriceKey } & TennisPriceItem)[]): TennisPrices {
  const prices = { ...DEFAULT_TENNIS_PRICES };
  for (const { key, label, price, unit, description } of rows) {
    prices[key] = { label, price, unit, description };
  }
  return prices;
}

/** In page order, with each position's key. */
export function tennisPriceList(prices: TennisPrices): ({ key: TennisPriceKey } & TennisPriceItem)[] {
  return TENNIS_PRICE_KEYS.map((key) => ({ key, ...prices[key] }));
}
