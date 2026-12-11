import Link from "next/link";
import { redirect } from "next/navigation";

import { TennisPricingForm } from "@/components/admin/tennis-pricing-form";
import { TennisPricingImageCard } from "@/components/admin/tennis-pricing-image-card";
import { isDomainAdmin } from "@/lib/permissions";
import { getTennisPricing } from "@/lib/queries/tennis-pricing";

/** Tennis prices (/tennis/pricing) - Tennis admins and superadmins (docs/TENNIS_PRICING.md). */
export default async function AdminPricingPage() {
  if (!(await isDomainAdmin("TENNIS"))) {
    redirect("/admin");
  }

  const { intro, introEn, prices, image, savedEn } = await getTennisPricing();

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-foreground/80">
        Сторінка{" "}
        <Link href="/tennis/pricing" className="underline underline-offset-4 hover:text-foreground">
          «Ціни»
        </Link>{" "}
        розділу Теніс: чотири позиції прайсу, текст під заголовком і картинка-прайс.
      </p>
      <TennisPricingForm intro={intro} prices={prices} savedEn={savedEn} englishFallback={{ introEn }} />
      <TennisPricingImageCard image={image} />
    </div>
  );
}
