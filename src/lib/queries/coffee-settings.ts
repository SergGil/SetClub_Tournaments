import { prisma } from "@/lib/db";

/** Fixed id for the CoffeePageSettings singleton row - see prisma/schema.prisma. */
export const COFFEE_PAGE_SETTINGS_ID = "coffee-hero";

const DEFAULTS = {
  heroTitle: "Меню",
  heroSubtitle: "Спешелті кава, чай і матча в затишному просторі клубу.",
};

const DEFAULTS_EN = {
  heroTitle: "Menu",
  heroSubtitle: "Coffee, tea and matcha in the club's cosy space.",
};

/**
 * The /coffee page's hero title/subtitle - falls back to the original hardcoded copy until an admin saves the form once (actions/coffee-settings.ts).
 * The English pair (/en/coffee) is the admin's own `*En` text; when that's empty, the shipped English
 * default only while the Ukrainian text is still the default too (an edited Ukrainian line with a stale
 * English default would say something else), otherwise null - the page then shows the Ukrainian text.
 */
export async function getCoffeePageSettings() {
  const row = await prisma.coffeePageSettings.findUnique({ where: { id: COFFEE_PAGE_SETTINGS_ID } });
  const heroTitle = row?.heroTitle ?? DEFAULTS.heroTitle;
  const heroSubtitle = row?.heroSubtitle ?? DEFAULTS.heroSubtitle;
  return {
    heroTitle,
    heroSubtitle,
    heroTitleEn: row?.heroTitleEn || (heroTitle === DEFAULTS.heroTitle ? DEFAULTS_EN.heroTitle : null),
    heroSubtitleEn: row?.heroSubtitleEn || (heroSubtitle === DEFAULTS.heroSubtitle ? DEFAULTS_EN.heroSubtitle : null),
    /** What an admin saved, without the fallback - what the admin form edits (EnglishField's `fallback`). */
    savedEn: { heroTitleEn: row?.heroTitleEn ?? null, heroSubtitleEn: row?.heroSubtitleEn ?? null },
  };
}
