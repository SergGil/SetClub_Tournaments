import type { Metadata } from "next";

import { localizePath } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";

/**
 * A page's canonical URL in its own language plus hreflang links to both
 * versions (docs/I18N.md, docs/SEO.md). `path` is the Ukrainian (unprefixed)
 * route without a query string - the same value a page used to pass as
 * `alternates.canonical`. Ukrainian is x-default: the club's own language and
 * the version at the URLs Google already knows.
 */
export function localeAlternates(path: string, locale: Locale): NonNullable<Metadata["alternates"]> {
  return {
    canonical: localizePath(path, locale),
    languages: {
      uk: path,
      en: localizePath(path, "en"),
      "x-default": path,
    },
  };
}
