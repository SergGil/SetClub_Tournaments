import Link from "@/components/localized-link";

import { Button } from "@/components/ui/button";
import { getTranslator } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getTranslator();
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
        {t("Сторінку не знайдено", "Page not found")}
      </h1>
      <p className="text-foreground/80">
        {t("Можливо, її видалили або посилання застаріло.", "It may have been removed, or the link is out of date.")}
      </p>
      <Button render={<Link href="/" />} className="mt-2">
        {t("На головну", "Back to home")}
      </Button>
    </div>
  );
}
