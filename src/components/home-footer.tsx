import { MapPin } from "lucide-react";

import { translator } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";
import { GOOGLE_MAPS_URL, INSTAGRAM_URL, SITE_PHONE, SITE_PHONE_TEL } from "@/lib/site";

const ICON_LINK_CLASS =
  "flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 transition-colors hover:border-home-accent hover:bg-home-accent hover:text-home-accent-ink";

export function HomeFooter({ locale = "uk" }: { locale?: Locale }) {
  const t = translator(locale);
  return (
    <div className="relative bg-neutral-950 px-6 py-7 text-white">
      <div
        className="absolute inset-x-0 top-0 h-px opacity-60"
        style={{
          background:
            "linear-gradient(90deg, transparent, var(--primary) 30%, var(--home-accent) 55%, var(--primary) 80%, transparent)",
        }}
        aria-hidden
      />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5">
        <div className="flex flex-wrap items-baseline gap-3">
          <span
            className="flex items-center gap-1.5 text-sm font-bold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            <span className="size-1.5 rounded-full bg-primary" aria-hidden />
            SET.club
          </span>
          <span className="text-sm text-white/50">
            {t("Теніс · Кава · Падел — м. Південне, Одеська обл.", "Tennis · Coffee · Padel — Pivdenne, Odesa region")}
          </span>
        </div>

        {/* Email is hidden entirely for now - the club doesn't have one yet;
            add it back here, next to the phone, once it exists. */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-sm text-white/50">
          <a href={SITE_PHONE_TEL} className="text-white/85 hover:text-white">
            {SITE_PHONE}
          </a>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={GOOGLE_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={ICON_LINK_CLASS}
            aria-label={t("SET.club на Google Maps", "SET.club on Google Maps")}
            title="Google Maps"
          >
            <MapPin className="size-4" strokeWidth={1.8} aria-hidden />
          </a>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={ICON_LINK_CLASS}
            aria-label="Instagram SET.club"
            title="Instagram"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  );
}
