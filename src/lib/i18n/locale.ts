/**
 * The site's two languages (docs/I18N.md). Ukrainian lives at the URLs the
 * site always had; English is the same page under an `/en` prefix, which
 * src/proxy.ts strips before routing (no `app/[locale]` folder) and passes on
 * as the LOCALE_HEADER request header. Isomorphic: no server-only imports, so
 * client components and the proxy share it.
 */
export const LOCALES = ["uk", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "uk";

/** Set by src/proxy.ts on every `/en/...` request; read by getLocale() (./server.ts). */
export const LOCALE_HEADER = "x-setclub-locale";

const EN_PREFIX = "/en";

export function isLocale(value: unknown): value is Locale {
  return value === "uk" || value === "en";
}

/** True for "/en" and "/en/..." - not for "/energy". */
export function hasEnPrefix(pathname: string): boolean {
  return pathname === EN_PREFIX || pathname.startsWith(`${EN_PREFIX}/`);
}

/** "/en/tournaments" -> "/tournaments", "/en" -> "/", anything else unchanged. */
export function stripLocale(pathname: string): string {
  if (!hasEnPrefix(pathname)) return pathname;
  return pathname.slice(EN_PREFIX.length) || "/";
}

export function localeFromPathname(pathname: string): Locale {
  return hasEnPrefix(pathname) ? "en" : "uk";
}

/**
 * Paths that exist in one language only and are never prefixed: the admin
 * panel stays Ukrainian, API routes aren't pages, and the rest are files.
 */
const UNLOCALIZED_PREFIXES = ["/admin", "/api", "/_next", "/index.md", "/llms.txt", "/robots.txt", "/sitemap.xml"];

export function isLocalizablePath(pathname: string): boolean {
  return !UNLOCALIZED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * The same page in `locale`: "/tournaments?x=1" -> "/en/tournaments?x=1" for
 * English, the unprefixed path for Ukrainian. Leaves external URLs, anchors,
 * relative paths and unlocalized paths (admin, API) alone.
 */
export function localizePath(href: string, locale: Locale): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const match = /^([^?#]*)(.*)$/.exec(href)!;
  const pathname = stripLocale(match[1] || "/");
  const rest = match[2];
  if (locale === DEFAULT_LOCALE || !isLocalizablePath(pathname)) return pathname + rest;
  return (pathname === "/" ? EN_PREFIX : EN_PREFIX + pathname) + rest;
}

/** A value in both languages - copy that lives in a constant rather than inline in JSX. */
export type Localized<T = string> = { uk: T; en: T };

export function pick<T>(value: Localized<T>, locale: Locale): T {
  return value[locale];
}

/** `t("Турніри", "Tournaments")` - the inline form of Localized, both languages side by side. */
export type Translate = <T>(uk: T, en: T) => T;

export function translator(locale: Locale): Translate {
  return locale === "en" ? (_uk, en) => en : (uk) => uk;
}

/** BCP 47 tag for Intl formatters. */
export function intlLocale(locale: Locale): string {
  return locale === "en" ? "en-GB" : "uk-UA";
}

/** Open Graph's og:locale form. */
export function ogLocale(locale: Locale): string {
  return locale === "en" ? "en_GB" : "uk_UA";
}
