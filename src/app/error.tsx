"use client";

import Link from "@/components/localized-link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
        {t("Щось пішло не так", "Something went wrong")}
      </h1>
      <p className="text-foreground/80">
        {t("Сталася неочікувана помилка. Спробуйте ще раз.", "An unexpected error occurred. Please try again.")}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <Button onClick={() => unstable_retry()}>{t("Спробувати ще раз", "Try again")}</Button>
        <Button variant="outline" render={<Link href="/" />}>
          {t("На головну", "Back to home")}
        </Button>
      </div>
    </div>
  );
}
