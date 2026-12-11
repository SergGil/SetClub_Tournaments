import { Coffee, HardHat, Trophy } from "lucide-react";
import Image from "next/image";
import Link from "@/components/localized-link";
import type { ComponentType } from "react";

import { Badge } from "@/components/ui/badge";
import type { AdminDomain } from "@/generated/prisma/enums";
import { localizedOptionalText, localizedText } from "@/lib/i18n/content";
import { type Locale, translator } from "@/lib/i18n/locale";
import type { HomePanelSettings, HomePanelText } from "@/lib/queries/home-panels";
import { HOME_PRIMARY_IMAGE } from "@/lib/structured-data";
import { cn } from "@/lib/utils";

type PanelMeta = {
  key: "coffee" | "tennis" | "padel";
  domain: AdminDomain;
  image: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
};

// Eyebrow/title/description live in the DB now (editable at /admin/home,
// see lib/queries/home-panels.ts) - only the non-text bits stay hardcoded
// here. All three photos are the club's own (public/split/).
const PANELS: PanelMeta[] = [
  // Also the homepage's primaryImageOfPage (Google's search thumbnail).
  { key: "coffee", domain: "COFFEE", image: HOME_PRIMARY_IMAGE.path, icon: Coffee },
  { key: "tennis", domain: "TENNIS", image: "/split/tennis.jpg", icon: Trophy },
  { key: "padel", domain: "PADEL", image: "/split/padel.jpg", icon: HardHat },
];

function localizedPanelText(settings: HomePanelSettings, locale: Locale): HomePanelText {
  return {
    eyebrow: localizedOptionalText(settings.eyebrow, settings.eyebrowEn, locale),
    title: localizedText(settings.title, settings.titleEn, locale),
    description: localizedOptionalText(settings.description, settings.descriptionEn, locale),
  };
}

const CTA_CLASS =
  "pointer-events-auto mt-1 rounded-full border px-5 py-2 text-xs font-semibold opacity-100 transition-all duration-300 md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100";

export function TripleSplit({
  padelAuthorized,
  panelText,
  locale = "uk",
}: {
  padelAuthorized: boolean;
  panelText: Record<AdminDomain, HomePanelSettings>;
  locale?: Locale;
}) {
  return (
    <div className="triple-split relative flex h-[640px] min-h-[460px] flex-col md:flex-row">
      {PANELS.map((panel) => (
        <SplitPanel
          key={panel.key}
          panel={panel}
          text={localizedPanelText(panelText[panel.domain], locale)}
          padelAuthorized={padelAuthorized}
          locale={locale}
        />
      ))}
    </div>
  );
}

function SplitPanel({
  panel,
  text,
  padelAuthorized,
  locale,
}: {
  panel: PanelMeta;
  text: HomePanelText;
  padelAuthorized: boolean;
  locale: Locale;
}) {
  const t = translator(locale);
  const Icon = panel.icon;
  const isPadel = panel.key === "padel";
  const isTennis = panel.key === "tennis";
  // Still "Coming Soon" visually for everyone (docs/HOMEPAGE.md) - but a
  // superadmin/PADEL-domain admin gets a real entry point here instead of
  // having to type the /padel URL by hand.
  const padelClickable = isPadel && padelAuthorized;

  return (
    // overflow-hidden, not overflow-y-auto: the earlier auto let a panel
    // become its own touch-scrollable region whenever its content didn't fit
    // the fixed-height mobile slice - since the background Image below is an
    // absolutely-positioned descendant of *this* div, scrolling that inner
    // region dragged the image along with it and made it hard to swipe past
    // the panel to reach the page below. overflow-hidden just crops instead
    // (same trade-off the pre-2026-08-15 version made) - see docs/CHANGELOG.md.
    <div className="split-panel group relative flex min-w-0 items-center justify-center overflow-hidden border-b border-white/10 text-center last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0">
      <div className="absolute inset-0 overflow-hidden">
        <Image
          src={panel.image}
          alt=""
          fill
          priority
          sizes="(max-width: 767px) 100vw, 50vw"
          className={cn(
            "object-cover transition-transform duration-500 ease-in-out group-hover:scale-105",
            isPadel && "opacity-75 grayscale-50",
          )}
        />
      </div>
      <div className="hero-grain absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/20" />

      {isTennis && (
        <Link
          href="/tennis"
          aria-label={t("Теніс — перейти на сторінку клубу", "Tennis — go to the club page")}
          className="absolute inset-0 z-10"
        >
          <span className="sr-only">{t("Теніс", "Tennis")}</span>
        </Link>
      )}

      {/* Tennis/Padel already get this full-panel overlay; Coffee didn't,
          leaving "Меню кав'ярні" — a CTA that's opacity-0 until :hover from
          md: up (see CTA_CLASS) — the *only* way into /coffee on any hover-less
          pointer (tablets, touch laptops, landscape phones ≥768px). The panel
          itself is now always tappable, same as its siblings; the CTA stays
          as a visible affordance below md: and a hover bonus above it. */}
      {panel.key === "coffee" && (
        <Link
          href="/coffee"
          aria-label={t("Кава — перейти на сторінку кав'ярні", "Coffee — go to the café page")}
          className="absolute inset-0 z-10"
        >
          <span className="sr-only">{t("Кава", "Coffee")}</span>
        </Link>
      )}

      {padelClickable && (
        <Link
          href="/padel"
          aria-label={t("Падел — перейти на сторінку розділу (адмін)", "Padel — go to the section page (admin)")}
          className="absolute inset-0 z-10"
        >
          <span className="sr-only">{t("Падел", "Padel")}</span>
        </Link>
      )}

      <div className="relative z-20 flex flex-col items-center gap-2 px-6 pointer-events-none">
        {/* In-flow, not absolutely pinned to the panel's top - with three
            panels stacked on a short mobile viewport (each panel only gets a
            slice of triple-split's fixed height), a fixed `top-6` badge
            collided with the vertically-centered eyebrow text below it
            instead of stacking above it. */}
        {isPadel && (
          <Badge className="gap-1.5 bg-home-accent tracking-wide text-home-accent-ink uppercase">
            <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-home-accent-ink" aria-hidden />
            Coming Soon
          </Badge>
        )}
        {text.eyebrow && (
          <span className="border-b border-home-accent pb-1 font-mono text-[0.68rem] font-medium tracking-[0.16em] text-white/75 uppercase">
            {text.eyebrow}
          </span>
        )}
        <Icon className="size-6 text-white/80" aria-hidden />
        <div
          className="text-[clamp(2.4rem,9vw,5.5rem)] leading-[0.94] font-bold tracking-tight text-white"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {text.title}
        </div>
        {text.description && (
          <p className="max-w-[34ch] text-sm text-white/70 opacity-100 transition-all duration-300 md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100">
            {text.description}
          </p>
        )}

        {panel.key === "coffee" && (
          <Link
            href="/coffee"
            className={cn(CTA_CLASS, "border-white/35 text-white hover:border-home-accent hover:bg-home-accent hover:text-home-accent-ink")}
          >
            {t("Меню кав'ярні", "Café menu")}
          </Link>
        )}

        {isTennis && (
          <Link
            href="/tennis/pricing"
            className={cn(CTA_CLASS, "border-white/35 text-white hover:border-home-accent hover:bg-home-accent hover:text-home-accent-ink")}
          >
            {t("Забронювати корт", "Book a court")}
          </Link>
        )}

        {isPadel && !padelAuthorized && (
          <span
            aria-disabled="true"
            className={cn(CTA_CLASS, "cursor-not-allowed border-white/15 text-white/50 md:group-hover:opacity-70")}
          >
            {t("Незабаром", "Soon")}
          </span>
        )}

        {padelClickable && (
          <Link
            href="/padel"
            className={cn(CTA_CLASS, "border-white/35 text-white hover:border-home-accent hover:bg-home-accent hover:text-home-accent-ink")}
          >
            {t("Переглянути (адмін)", "Open (admin)")}
          </Link>
        )}
      </div>
    </div>
  );
}
