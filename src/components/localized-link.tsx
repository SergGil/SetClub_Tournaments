"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";

import { useLocale } from "@/lib/i18n/client";
import { localizePath } from "@/lib/i18n/locale";

/**
 * next/link that keeps the visitor in their language: on an English page an
 * internal href gets the `/en` prefix (localizePath). Public pages import this
 * instead of next/link (tests/lib/i18n-links.test.ts enforces it), so a new
 * link can't silently drop an English visitor back into Ukrainian.
 */
export default function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
  const locale = useLocale();
  const localized =
    typeof href === "string"
      ? localizePath(href, locale)
      : href.pathname
        ? { ...href, pathname: localizePath(href.pathname, locale) }
        : href;
  return <NextLink href={localized} {...props} />;
}
