import { headers } from "next/headers";

import { LOCALE_HEADER, translator } from "@/lib/i18n/locale";
import type { Locale, Translate } from "@/lib/i18n/locale";

/**
 * The current request's language, from the header src/proxy.ts sets on
 * `/en/...` requests. A Request-time API, but every page already renders
 * dynamically (auth() in Nav), so it costs nothing extra (docs/I18N.md).
 * Server Components, generateMetadata and server utilities only.
 */
export async function getLocale(): Promise<Locale> {
  const requestHeaders = await headers();
  return requestHeaders.get(LOCALE_HEADER) === "en" ? "en" : "uk";
}

/** `const { locale, t } = await getTranslator();` then `t("Турніри", "Tournaments")`. */
export async function getTranslator(): Promise<{ locale: Locale; t: Translate }> {
  const locale = await getLocale();
  return { locale, t: translator(locale) };
}
