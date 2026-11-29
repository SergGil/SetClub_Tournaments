import type { Metadata } from "next";
import Image from "next/image";

import { HERO_GLOW_GRADIENT } from "@/components/page-hero-glow";
import { getTennisPricing } from "@/lib/queries/tennis-pricing";
import { pricingSeoDescription, sectionPageMetadata, SECTION_SEO } from "@/lib/section-seo";
import { SITE_PHONE, SITE_PHONE_TEL } from "@/lib/site";
import { formatPrice, tennisPriceList } from "@/lib/tennis-pricing";
import type { TennisPriceItem } from "@/lib/tennis-pricing";
import { cn } from "@/lib/utils";

// Prices are edited at /admin/pricing, so the description quoting them is built per request too.
export async function generateMetadata(): Promise<Metadata> {
  const { prices } = await getTennisPricing();
  return sectionPageMetadata({ ...SECTION_SEO.pricing, description: pricingSeoDescription(prices) });
}

export default async function TennisPricingPage() {
  const { intro, prices, image } = await getTennisPricing();

  return (
    <div
      className="relative left-1/2 right-1/2 -mx-[50vw] -my-8 w-screen bg-background px-6 py-16 text-foreground"
      style={{ backgroundImage: HERO_GLOW_GRADIENT.tennis, backgroundAttachment: "fixed" }}
    >
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">Теніс</p>
        <h1
          className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Ціни та послуги
        </h1>
        <p className="mt-3 max-w-xl text-foreground/70">{intro}</p>

        <div className={cn("mt-10 grid gap-10", image.kind !== "hidden" && "lg:grid-cols-[minmax(0,320px)_1fr]")}>
          {image.kind !== "hidden" && (
            <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-border">
              <Image
                src={image.url}
                alt="Прайс клубу SET.club: оренда корту, прокат інвентаря, корзина м'ячів, тенісна пушка"
                fill
                sizes="(max-width: 1024px) 100vw, 320px"
                className="object-cover"
              />
            </div>
          )}

          {/* Without the image the grid has the full width - one row of four on desktop. */}
          <div
            className={cn(
              "grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2",
              image.kind === "hidden" && "lg:grid-cols-4",
            )}
          >
            {tennisPriceList(prices).map(({ key, ...item }) => (
              <PriceBlock key={key} {...item} />
            ))}
          </div>
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          Бронювання та уточнення — за телефоном клубу:{" "}
          <a className="text-foreground/80 underline underline-offset-4 hover:text-foreground" href={SITE_PHONE_TEL}>
            {SITE_PHONE}
          </a>
          .
        </p>
      </div>
    </div>
  );
}

function PriceBlock({ label, unit, price, description }: TennisPriceItem) {
  return (
    <div className="bg-card p-8">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-3 text-4xl font-extrabold tracking-tight">{formatPrice(price)}</div>
      <div className="mt-1 text-sm text-muted-foreground">{unit}</div>
      <p className="mt-3 text-sm text-foreground/70">{description}</p>
    </div>
  );
}
