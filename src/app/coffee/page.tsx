import type { Metadata } from "next";
import localFont from "next/font/local";
import Image from "next/image";

import { localizedOptionalText, localizedText } from "@/lib/i18n/content";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { getCoffeePageSettings } from "@/lib/queries/coffee-settings";
import { getActiveMenuSections } from "@/lib/queries/menu";
import { publicPhotoUrl } from "@/lib/r2";
import { sectionPageMetadata, sectionSeo } from "@/lib/section-seo";

// Self-hosted, already subset to Latin + Cyrillic (src/app/fonts/README.md).
// Identifiers are unique across the app (not `display`/`body`): next/font/local derives the CSS
// font-family name from them, and layout.tsx already has a `display` font.
const coffeeDisplay = localFont({
  src: "../fonts/playfair-display-latin-cyrillic.woff2",
  weight: "400 900",
  variable: "--font-coffee-display",
  adjustFontFallback: "Times New Roman",
});

const coffeeBody = localFont({
  src: [
    { path: "../fonts/pt-serif-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/pt-serif-700-normal.woff2", weight: "700", style: "normal" },
    { path: "../fonts/pt-serif-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../fonts/pt-serif-700-italic.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-coffee-body",
  adjustFontFallback: "Times New Roman",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return sectionPageMetadata(sectionSeo("coffee", locale), locale);
}

export default async function CoffeePage() {
  const [sections, heroSettings, { locale, t }] = await Promise.all([
    getActiveMenuSections(),
    getCoffeePageSettings(),
    getTranslator(),
  ]);
  const listSections = sections.filter((s) => s.layout === "LIST");
  const cardSections = sections.filter((s) => s.layout === "CARDS");

  return (
    <div
      className={`${coffeeDisplay.variable} ${coffeeBody.variable} coffee-theme relative left-1/2 right-1/2 -mx-[50vw] -my-8 w-screen bg-coffee-bg px-6 py-16 text-coffee-ink`}
      style={{ fontFamily: "var(--font-coffee-body)" }}
    >
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <p className="text-xs font-medium tracking-[0.2em] text-coffee-accent uppercase">
            {t("Кав'ярня SET.club", "SET.club café")}
          </p>
          <h1
            className="mt-3 text-5xl font-bold tracking-tight sm:text-6xl"
            style={{ fontFamily: "var(--font-coffee-display)" }}
          >
            {localizedText(heroSettings.heroTitle, heroSettings.heroTitleEn, locale)}
          </h1>
          <p className="mx-auto mt-4 max-w-md text-coffee-ink/70">
            {localizedText(heroSettings.heroSubtitle, heroSettings.heroSubtitleEn, locale)}
          </p>
        </div>

        {listSections.length > 0 && (
          <section className="mt-16">
            <h2
              className="text-center text-2xl font-bold tracking-tight"
              style={{ fontFamily: "var(--font-coffee-display)" }}
            >
              {t("Напої", "Drinks")}
            </h2>
            <div className="mx-auto mt-2 h-px w-16 bg-coffee-accent/40" />

            <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2">
              {listSections.map((section) => (
                <div key={section.id}>
                  <h3 className="text-sm font-bold tracking-[0.14em] text-coffee-accent uppercase">
                    {localizedText(section.name, section.nameEn, locale)}
                  </h3>
                  <ul className="mt-4 flex flex-col gap-2.5">
                    {section.items.map((item) => (
                      <li key={item.id} className="flex items-baseline justify-between gap-3 text-coffee-ink">
                        <span>{localizedText(item.name, item.nameEn, locale)}</span>
                        <span className="h-px flex-1 translate-y-[-4px] border-b border-dotted border-coffee-ink/25" />
                        <span className="whitespace-nowrap text-coffee-ink/70">
                          {item.price} {t("грн", "UAH")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {cardSections.map((section) => (
          <section key={section.id} className="mt-20">
            <div className="text-center">
              {section.tagline && (
                <span className="inline-block rounded-full border border-coffee-accent/40 px-4 py-1 text-xs text-coffee-accent italic">
                  {localizedOptionalText(section.tagline, section.taglineEn, locale)}
                </span>
              )}
              <h2
                className={`mt-4 text-3xl font-bold tracking-tight sm:text-4xl ${
                  section.name.toLowerCase().includes("matcha") ? "text-coffee-accent" : ""
                }`}
                style={{ fontFamily: "var(--font-coffee-display)" }}
              >
                {localizedText(section.name, section.nameEn, locale)}
              </h2>
            </div>

            <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2">
              {section.items.map((item) => (
                <MenuCard
                  key={item.id}
                  name={localizedText(item.name, item.nameEn, locale)}
                  description={localizedOptionalText(item.description, item.descriptionEn, locale)}
                  price={item.price}
                  photoKey={item.photoKey}
                  accent={section.name.toLowerCase().includes("matcha")}
                  currency={t("грн", "UAH")}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function MenuCard({
  name,
  description,
  price,
  photoKey,
  accent,
  currency,
}: {
  name: string;
  description: string | null;
  price: number;
  photoKey: string | null;
  accent?: boolean;
  currency: string;
}) {
  return (
    <div className="text-center">
      {photoKey && (
        <div className="relative mx-auto aspect-[4/5] w-40">
          <Image
            src={publicPhotoUrl(photoKey)}
            alt={name}
            fill
            sizes="160px"
            className="object-contain drop-shadow-[0_8px_10px_rgba(43,36,29,0.18)]"
          />
        </div>
      )}
      <h3
        className={`mt-3 text-xl font-bold ${accent ? "text-coffee-accent" : "text-coffee-ink"}`}
        style={{ fontFamily: "var(--font-coffee-display)" }}
      >
        {name}
      </h3>
      {description && <p className="mx-auto mt-1 max-w-[26ch] text-sm text-coffee-ink/70">{description}</p>}
      <p className="mt-2 text-coffee-ink/85">
        {price} {currency}
      </p>
    </div>
  );
}
