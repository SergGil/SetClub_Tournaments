"use server";

import { signOut } from "@/lib/auth";

/** Back to the homepage in the visitor's language (docs/I18N.md) - `locale` comes from the client, so only "en" changes anything. */
export async function signOutAction(locale?: unknown) {
  await signOut({ redirectTo: locale === "en" ? "/en" : "/" });
}
