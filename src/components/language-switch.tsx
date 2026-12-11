"use client";

import { useLocale, useRoutePathname } from "@/lib/i18n/client";
import { isLocalizablePath, localizePath } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

const OPTIONS: { locale: Locale; label: string; name: string }[] = [
  { locale: "uk", label: "УКР", name: "Українська" },
  { locale: "en", label: "EN", name: "English" },
];

/**
 * УКР / EN: the same page in the other language. A plain <a>, not <Link>, on
 * purpose (docs/I18N.md): `/x` and `/en/x` are the same route after the
 * proxy rewrite, so a client-side navigation would keep the root layout (nav,
 * footer) in the old language. The query string is carried over at click
 * time. Hidden on the admin panel, which is Ukrainian only.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = useRoutePathname();
  if (!isLocalizablePath(pathname)) return null;

  return (
    <div className={cn("flex items-center text-xs font-medium", className)}>
      {OPTIONS.map((option, index) => {
        const active = option.locale === locale;
        const href = localizePath(pathname, option.locale);
        return (
          <span key={option.locale} className="flex items-center">
            {index > 0 && <span className="px-1 text-muted-foreground/60">/</span>}
            {active ? (
              <span aria-current="true" className="text-foreground">
                {option.label}
              </span>
            ) : (
              <a
                href={href}
                hrefLang={option.locale}
                lang={option.locale}
                title={option.name}
                aria-label={option.name}
                className="text-muted-foreground transition-colors hover:text-foreground"
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  window.location.assign(href + window.location.search + window.location.hash);
                }}
              >
                {option.label}
              </a>
            )}
          </span>
        );
      })}
    </div>
  );
}
