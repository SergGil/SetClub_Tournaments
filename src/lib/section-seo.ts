import type { Metadata } from "next";

import { localizePath, ogLocale } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";
import { SITE_NAME, SITE_PHONE } from "@/lib/site";
import { TENNIS_COACHES } from "@/lib/tennis-coaches";
import { DEFAULT_TENNIS_PRICES, localizedPriceItem, shortPrice } from "@/lib/tennis-pricing";
import type { TennisPrices } from "@/lib/tennis-pricing";

export type SectionSeo = {
  /** Route path, also the canonical URL. */
  path: string;
  /** Without the brand - the root layout's template appends " · SET.club". */
  title: string;
  description: string;
};

/**
 * The pricing page's meta description, with the live prices - an admin edits
 * them at /admin/pricing, so the page builds this per request
 * (generateMetadata). The nouns stay fixed rather than following the admin's
 * labels: "ґрунтового корту" is the search phrase, and the four positions are
 * fixed anyway. shortPrice writes "/год" only for an hourly unit.
 */
export function pricingSeoDescription(prices: TennisPrices, locale: Locale = "uk"): string {
  if (locale === "en") {
    const price = (key: keyof TennisPrices) => shortPrice(localizedPriceItem(prices[key], locale), locale);
    return (
      `Clay court rental — ${price("COURT_RENTAL")}, equipment rental — ${price("EQUIPMENT_RENTAL")}, ` +
      `ball basket — ${price("BALL_BASKET")}, ball machine — ${price("BALL_MACHINE")}. Booking: ${SITE_PHONE}.`
    );
  }
  return (
    `Оренда ґрунтового корту — ${shortPrice(prices.COURT_RENTAL)}, ` +
    `прокат інвентаря — ${shortPrice(prices.EQUIPMENT_RENTAL)}, ` +
    `корзина м'ячів — ${shortPrice(prices.BALL_BASKET)}, ` +
    `тенісна пушка — ${shortPrice(prices.BALL_MACHINE)}. Бронювання: ${SITE_PHONE}.`
  );
}

/**
 * Search titles and descriptions for the club's main public pages
 * (docs/SEO.md, "Заголовки й описи сторінок"). Worded the way people search
 * in Ukrainian ("оренда тенісного корту Південне", "школа тенісу для дітей"),
 * with the town name in every title - a short "Ціни · SET.club" matches
 * nothing anyone types. Titles stay within ~65 characters with the brand and
 * descriptions within ~160, so Google doesn't cut them off
 * (tests/lib/section-seo.test.ts). Facts come from the same constants the
 * pages render (prices, coaches), so a description can't contradict its page.
 */
export const SECTION_SEO = {
  tennis: {
    path: "/tennis",
    title: "Тенісний клуб у Південному: корти, турніри, рейтинг",
    description:
      `Тенісний клуб ${SITE_NAME} у Південному, Одеська обл.: ґрунтові корти, турніри 1×1, 2×2 і змішані, ` +
      "рейтинг гравців, результати матчів і новини клубу.",
  },
  pricing: {
    path: "/tennis/pricing",
    title: "Оренда тенісного корту в Південному — ціни",
    // With the shipped prices - the live page replaces it via pricingSeoDescription.
    description: pricingSeoDescription(DEFAULT_TENNIS_PRICES),
  },
  school: {
    path: "/tennis/school",
    title: "Школа тенісу для дітей у Південному",
    description:
      `Школа тенісу ${SITE_NAME} у Південному набирає дітей від 4 років. Групи формуються за віком, ` +
      `запис за телефоном ${SITE_PHONE}.`,
  },
  coaches: {
    path: "/tennis/coaches",
    title: "Тренери з тенісу в Південному",
    description:
      `Тренери ${SITE_NAME}: ${TENNIS_COACHES.map((coach) => coach.name).join(", ")}. ` +
      `Тренування для гравців будь-якого рівня, запис за телефоном ${SITE_PHONE}.`,
  },
  tournaments: {
    path: "/tournaments",
    title: "Тенісні турніри в Південному: результати",
    description:
      `Тенісні турніри ${SITE_NAME} у Південному: одиночні, парні та змішані формати, сітки, ` +
      "рахунки матчів і підсумкові місця кожного турніру.",
  },
  coffee: {
    path: "/coffee",
    // "матча-меню", never "матчі": on a tennis site that also reads as "matches".
    title: "Кав'ярня в Південному: кава, чай і матча-меню",
    description:
      `Кав'ярня тенісного клубу ${SITE_NAME} у Південному: кава, чай, авторські напої та велике ` +
      "матча-меню. Актуальне меню з цінами.",
  },
} satisfies Record<string, SectionSeo>;

export type SectionKey = keyof typeof SECTION_SEO;

/**
 * SECTION_SEO for the English version (docs/I18N.md): the same pages, worded
 * the way a visitor searches in English ("tennis court rental Pivdenne"),
 * within the same length limits (tests/lib/section-seo.test.ts).
 */
export const SECTION_SEO_EN = {
  tennis: {
    path: "/tennis",
    title: "Tennis club in Pivdenne: courts, tournaments, rating",
    description:
      `${SITE_NAME} tennis club in Pivdenne, Odesa region: clay courts, singles, doubles and mixed tournaments, ` +
      "player ratings, match results and club news.",
  },
  pricing: {
    path: "/tennis/pricing",
    title: "Tennis court rental in Pivdenne — prices",
    description: pricingSeoDescription(DEFAULT_TENNIS_PRICES, "en"),
  },
  school: {
    path: "/tennis/school",
    title: "Tennis school for kids in Pivdenne",
    description:
      `The ${SITE_NAME} tennis school in Pivdenne takes children from 4 years old. Groups are formed by age; ` +
      `sign up by phone ${SITE_PHONE}.`,
  },
  coaches: {
    path: "/tennis/coaches",
    title: "Tennis coaches in Pivdenne",
    description:
      `${SITE_NAME} coaches: ${TENNIS_COACHES.map((coach) => coach.nameEn).join(", ")}. ` +
      `Sessions for players of any level, sign up by phone ${SITE_PHONE}.`,
  },
  tournaments: {
    path: "/tournaments",
    title: "Tennis tournaments in Pivdenne: results",
    description:
      `${SITE_NAME} tennis tournaments in Pivdenne: singles, doubles and mixed formats, draws, ` +
      "match scores and final placings of every tournament.",
  },
  coffee: {
    path: "/coffee",
    title: "Café in Pivdenne: coffee, tea and a matcha menu",
    description:
      `The ${SITE_NAME} tennis club café in Pivdenne: coffee, tea, signature drinks and a big ` +
      "matcha menu. Current menu with prices.",
  },
} satisfies Record<SectionKey, SectionSeo>;

export function sectionSeo(key: SectionKey, locale: Locale): SectionSeo {
  return (locale === "en" ? SECTION_SEO_EN : SECTION_SEO)[key];
}

/** The site-wide share image (src/app/api/share/default) - also the root layout's default. */
export const DEFAULT_SHARE_IMAGE = { url: "/api/share/default", width: 1200, height: 630, alt: SITE_NAME };

/**
 * Full metadata for one of SECTION_SEO's pages: title, description,
 * canonical, and link previews. openGraph/twitter must be restated whole -
 * Next merges metadata shallowly per top-level key, so setting any of it here
 * would otherwise drop the layout's site name, locale and image.
 */
export function sectionPageMetadata({ path, title, description }: SectionSeo, locale: Locale = "uk"): Metadata {
  const fullTitle = `${title} · ${SITE_NAME}`;
  const alternates = localeAlternates(path, locale);
  return {
    title,
    description,
    alternates,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: ogLocale(locale),
      url: localizePath(path, locale),
      title: fullTitle,
      description,
      images: [DEFAULT_SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [DEFAULT_SHARE_IMAGE.url],
    },
  };
}
