import type { Locale } from "@/lib/i18n/locale";

/**
 * Admin-entered text with an optional English twin column (`nameEn`,
 * `titleEn`… - docs/I18N.md, "Контент з бази"): the English one on the
 * English version when an admin filled it in, otherwise the Ukrainian
 * original, so nothing ever renders empty.
 */
export function localizedText(uk: string, en: string | null | undefined, locale: Locale): string {
  return locale === "en" && en?.trim() ? en : uk;
}

/** Same, for an optional field (a description that may itself be empty). */
export function localizedOptionalText(
  uk: string | null | undefined,
  en: string | null | undefined,
  locale: Locale,
): string | null {
  if (locale === "en" && en?.trim()) return en;
  return uk ?? null;
}

type NamedTournament = { name: string; nameEn?: string | null };

/** A tournament's name in the page's language (Tournament.nameEn / PadelTournament.nameEn). */
export function tournamentName(tournament: NamedTournament, locale: Locale): string {
  return localizedText(tournament.name, tournament.nameEn, locale);
}

type NewsText = { title: string; body: string; titleEn?: string | null; bodyEn?: string | null };

/**
 * A news post with title/body in the page's language. The English pair is
 * used only as a pair - a translated title over a Ukrainian body would read
 * as a broken page - so either both English fields are filled or neither shows.
 */
export function localizedNewsPost<T extends NewsText>(post: T, locale: Locale): T {
  if (locale !== "en" || !post.titleEn?.trim() || !post.bodyEn?.trim()) return post;
  return { ...post, title: post.titleEn, body: post.bodyEn };
}
