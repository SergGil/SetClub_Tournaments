"use client";

import { useLocale, useRoutePathname } from "@/lib/i18n/client";
import { isLocalizablePath, localizePath } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

const OTHER: Record<Locale, { locale: Locale; label: string; name: string }> = {
  uk: { locale: "en", label: "EN", name: "English" },
  en: { locale: "uk", label: "УКР", name: "Українська" },
};

/**
 * "EN" on a Ukrainian page, "УКР" on an English one: the same page in the
 * other language. Only the other language, not both: the nav's right cluster
 * has no room to spare at the inline-nav breakpoint (see the width notes in
 * nav.tsx - a superadmin's row already fills it).
 *
 * A plain <a>, not <Link>, on purpose (docs/I18N.md): `/x` and `/en/x` are
 * the same route after the proxy rewrite, so a client-side navigation would
 * keep the root layout (nav, footer) in the old language. The query string is
 * carried over at click time. Hidden on the admin panel, which is Ukrainian
 * only.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = useRoutePathname();
  if (!isLocalizablePath(pathname)) return null;

  const other = OTHER[locale];
  const href = localizePath(pathname, other.locale);
  return (
    <a
      href={href}
      hrefLang={other.locale}
      lang={other.locale}
      title={other.name}
      aria-label={other.name}
      className={cn(
        "rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
        className,
      )}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.location.assign(href + window.location.search + window.location.hash);
      }}
    >
      {other.label}
    </a>
  );
}
