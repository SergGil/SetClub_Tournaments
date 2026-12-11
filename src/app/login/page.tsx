import { redirect } from "next/navigation";

import { SignInButton } from "@/components/auth-buttons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { authErrorMessage } from "@/lib/auth-error";
import { getTranslator } from "@/lib/i18n/server";
import { safeCallbackPath } from "@/lib/safe-redirect";
import { SITE_NAME } from "@/lib/site";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const session = await auth();
  const { callbackUrl, error } = await searchParams;
  const safeCallbackUrl = safeCallbackPath(callbackUrl);

  if (session?.user) {
    redirect(safeCallbackUrl);
  }

  const { locale, t } = await getTranslator();
  const errorMessage = authErrorMessage(error, locale);

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-6 py-16 text-center">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t(`Вхід у ${SITE_NAME}`, `Sign in to ${SITE_NAME}`)}</CardTitle>
          <CardDescription>
            {t(
              "Турніри, статистику й рейтинг видно без входу. Увійдіть через Google, щоб пов'язати акаунт із власним профілем гравця.",
              "Tournaments, stats and the rating are open without signing in. Sign in with Google to link your account to your own player profile.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {errorMessage && <p className="text-sm text-destructive">{errorMessage}</p>}
          <SignInButton callbackUrl={safeCallbackUrl} locale={locale} />
        </CardContent>
      </Card>
    </div>
  );
}
