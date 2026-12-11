"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";

import { useLocale } from "@/lib/i18n/client";
import { DEFAULT_LOCALE, isLocalizablePath, localizePath } from "@/lib/i18n/locale";

/**
 * next/link that keeps the visitor in their language: on an English page an
 * internal href gets the `/en` prefix (localizePath). Public pages import this
 * instead of next/link (tests/lib/i18n/links.test.ts enforces it), so a new
 * link can't silently drop an English visitor back into Ukrainian.
 *
 * A link from an English page to a one-language path (the admin panel's
 * "Адмін-панель", a tournament's "Керувати") is a full page load instead of a
 * client-side navigation: the root layout - <html lang>, the language
 * provider, the nav - survives a client-side navigation, so the Ukrainian
 * admin would render inside the English shell, and links back out of it
 * would keep the stale `/en` prefix (same reason LanguageSwitch is a plain
 * link).
 */
export default function Link({ href, onNavigate, ...props }: ComponentProps<typeof NextLink>) {
  const locale = useLocale();
  const pathname = typeof href === "string" ? href.split(/[?#]/)[0] : href.pathname;
  const localized =
    typeof href === "string"
      ? localizePath(href, locale)
      : href.pathname
        ? { ...href, pathname: localizePath(href.pathname, locale) }
        : href;
  const leavesLocale =
    locale !== DEFAULT_LOCALE && typeof localized === "string" && !!pathname?.startsWith("/") && !isLocalizablePath(pathname);

  return (
    <NextLink
      href={localized}
      onNavigate={
        leavesLocale
          ? (event) => {
              onNavigate?.(event);
              event.preventDefault();
              window.location.assign(localized);
            }
          : onNavigate
      }
      {...props}
    />
  );
}
