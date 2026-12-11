import { prisma } from "@/lib/db";
import type { AdminDomain } from "@/generated/prisma/enums";

export type HomePanelText = { eyebrow: string | null; title: string; description: string | null };

/** HomePanelText plus the English twins for /en (null or missing = show the Ukrainian text). */
export type HomePanelSettings = HomePanelText & {
  eyebrowEn?: string | null;
  titleEn?: string | null;
  descriptionEn?: string | null;
};

const DEFAULTS: Record<AdminDomain, HomePanelText> = {
  COFFEE: {
    eyebrow: "Спешелті",
    title: "КАВА",
    description: "Спешелті кава та корисні сніданки в затишному просторі клубу.",
  },
  TENNIS: {
    eyebrow: "Клуб",
    title: "ТЕНІС",
    description: "Ґрунтові корти та досвідчені тренери — турніри, рейтинг, тренування.",
  },
  PADEL: {
    eyebrow: "У будівництві",
    title: "ПАДЕЛ",
    description: "Скоро відкриття. Будівництво сучасних кортів у розпалі.",
  },
};

/**
 * Homepage TripleSplit's per-domain eyebrow/title/description - falls back
 * to the original hardcoded copy until an admin saves a given panel once
 * (actions/home-panels.ts). Once a row exists, its eyebrow/description are
 * used as-is, null included - an admin who deliberately clears one of those
 * optional fields should see it disappear, not silently revert to the
 * hardcoded default.
 */
const DEFAULTS_EN: Record<AdminDomain, HomePanelText> = {
  COFFEE: {
    eyebrow: "Café",
    title: "COFFEE",
    description: "Coffee, tea and a big matcha menu in the club's cosy space.",
  },
  TENNIS: {
    eyebrow: "Club",
    title: "TENNIS",
    description: "Clay courts and experienced coaches — tournaments, rating, training.",
  },
  PADEL: {
    eyebrow: "Under construction",
    title: "PADEL",
    description: "Opening soon. Modern courts are being built.",
  },
};

/**
 * An admin's own English text first; otherwise the shipped English default, but only while the
 * Ukrainian field is still the shipped default too - an edited Ukrainian line with the old English
 * default would say something else.
 */
function englishFallback(en: string | null | undefined, uk: string | null, defaultUk: string | null, defaultEn: string | null) {
  if (en?.trim()) return en;
  return uk === defaultUk ? defaultEn : null;
}

export async function getHomePanelSettings(): Promise<Record<AdminDomain, HomePanelSettings>> {
  const rows = await prisma.homePanelSettings.findMany();
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const domains = Object.keys(DEFAULTS) as AdminDomain[];

  return Object.fromEntries(
    domains.map((key) => {
      const row = byKey.get(key);
      const uk = row ? { eyebrow: row.eyebrow, title: row.title, description: row.description } : DEFAULTS[key];
      const settings: HomePanelSettings = {
        ...uk,
        eyebrowEn: englishFallback(row?.eyebrowEn, uk.eyebrow, DEFAULTS[key].eyebrow, DEFAULTS_EN[key].eyebrow),
        titleEn: englishFallback(row?.titleEn, uk.title, DEFAULTS[key].title, DEFAULTS_EN[key].title),
        descriptionEn: englishFallback(
          row?.descriptionEn,
          uk.description,
          DEFAULTS[key].description,
          DEFAULTS_EN[key].description,
        ),
      };
      return [key, settings];
    }),
  ) as Record<AdminDomain, HomePanelSettings>;
}
