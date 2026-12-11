"use client";

import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/lib/actions/auth";
import { useLocale, useT } from "@/lib/i18n/client";

function isRedirectError(error: unknown): boolean {
  return (
    error instanceof Error &&
    typeof (error as { digest?: string }).digest === "string" &&
    (error as { digest?: string }).digest!.startsWith("NEXT_REDIRECT")
  );
}

export function SignOutButton() {
  const t = useT();
  const locale = useLocale();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      await signOutAction(locale);
    } catch (error) {
      // signOutAction redirects on success, which Next.js implements by
      // throwing a special "NEXT_REDIRECT" error - let that propagate so
      // the navigation still happens; only a genuine failure gets a toast.
      if (isRedirectError(error)) throw error;
      setPending(false);
      toast.error(t("Не вдалося вийти з акаунту", "Couldn't sign out"));
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>{t("Вийти", "Sign out")}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Вийти з акаунту?", "Sign out of your account?")}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("Скасувати", "Cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void handleSignOut()} disabled={pending}>
            {pending ? t("Вихід…", "Signing out…") : t("Вийти", "Sign out")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
