"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useMemo } from "react";

import { DEFAULT_LOCALE, localizePath, stripLocale, translator } from "@/lib/i18n/locale";
import type { Locale, Translate } from "@/lib/i18n/locale";

// Defaults to Ukrainian, so a component rendered without the provider (unit
// tests, the admin panel) behaves exactly as before the English version.
const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Set once in the root layout from getLocale(). */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Client-side `t("Турніри", "Tournaments")`. */
export function useT(): Translate {
  const locale = useLocale();
  return useMemo(() => translator(locale), [locale]);
}

/**
 * usePathname() without the `/en` prefix. The browser keeps the `/en/...`
 * URL it asked for while the server rendered the rewritten path, so reading
 * the raw value would differ between SSR and hydration; both sides agree once
 * the prefix is gone. Compare routes with this, never with usePathname().
 */
export function useRoutePathname(): string {
  return stripLocale(usePathname() ?? "/");
}

/**
 * useRouter() whose push/replace keep the `/en` prefix - for filters that
 * build `${pathname}?...` from useRoutePathname(), which has no prefix.
 */
export function useLocalizedRouter(): ReturnType<typeof useRouter> {
  const router = useRouter();
  const locale = useLocale();
  return useMemo(
    () => ({
      ...router,
      // Rest args, not a fixed `options` - a call without options stays a one-argument call.
      push: (href, ...rest) => router.push(localizePath(href, locale), ...rest),
      replace: (href, ...rest) => router.replace(localizePath(href, locale), ...rest),
    }),
    [router, locale],
  );
}
