import { cache } from "react";

import { prisma } from "@/lib/db";
import { publicPhotoUrl } from "@/lib/r2";
import { DEFAULT_PRICING_IMAGE, DEFAULT_PRICING_INTRO, DEFAULT_PRICING_INTRO_EN, mergeTennisPrices } from "@/lib/tennis-pricing";
import { TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";
import type { TennisPriceEnglish, TennisPriceKey, TennisPrices } from "@/lib/tennis-pricing";

/** Fixed id for the TennisPricingSettings singleton row - see prisma/schema.prisma. */
export const TENNIS_PRICING_SETTINGS_ID = "tennis-pricing";

/** What the image card shows: the bundled card, an uploaded replacement, or nothing. */
export type TennisPricingImage =
  | { kind: "default"; url: string }
  | { kind: "custom"; url: string; key: string }
  | { kind: "hidden" };

export type TennisPricing = {
  intro: string;
  /** The English intro (docs/I18N.md); null when an admin rewrote the Ukrainian one without adding English. */
  introEn: string | null;
  prices: TennisPrices;
  image: TennisPricingImage;
  /**
   * The English an admin saved, without the shipped fallback that introEn and
   * prices carry - what /admin/pricing edits (EnglishField's `fallback`).
   */
  savedEn: { introEn: string | null; prices: Record<TennisPriceKey, TennisPriceEnglish> };
};

/** Just the four prices - for the homepage FAQ and /index.md, which quote them. */
export async function getTennisPrices(): Promise<TennisPrices> {
  return mergeTennisPrices(await prisma.tennisPrice.findMany());
}

/**
 * Everything /tennis/pricing and /admin/pricing show, with the shipped defaults
 * for anything never saved. React cache() so the pricing page's
 * generateMetadata and its body share one query per request (same pattern as
 * getTournamentById).
 */
export const getTennisPricing = cache(async (): Promise<TennisPricing> => {
  const [rows, settings] = await Promise.all([
    prisma.tennisPrice.findMany(),
    prisma.tennisPricingSettings.findUnique({ where: { id: TENNIS_PRICING_SETTINGS_ID } }),
  ]);

  let image: TennisPricingImage;
  if (settings?.imageHidden) image = { kind: "hidden" };
  else if (settings?.imageKey) image = { kind: "custom", url: publicPhotoUrl(settings.imageKey), key: settings.imageKey };
  else image = { kind: "default", url: DEFAULT_PRICING_IMAGE };

  return {
    intro: settings?.intro ?? DEFAULT_PRICING_INTRO,
    introEn:
      settings?.introEn ||
      (!settings || settings.intro === DEFAULT_PRICING_INTRO ? DEFAULT_PRICING_INTRO_EN : null),
    prices: mergeTennisPrices(rows),
    image,
    savedEn: {
      introEn: settings?.introEn ?? null,
      prices: Object.fromEntries(
        TENNIS_PRICE_KEYS.map((key) => {
          const row = rows.find((candidate) => candidate.key === key);
          return [key, { labelEn: row?.labelEn ?? null, unitEn: row?.unitEn ?? null, descriptionEn: row?.descriptionEn ?? null }];
        }),
      ) as Record<TennisPriceKey, TennisPriceEnglish>,
    },
  };
});
