import type { Locale } from "@/lib/i18n/locale";

// Auth.js error codes: https://authjs.dev/reference/core/errors
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  Configuration: "Проблема з налаштуваннями входу на сервері. Спробуйте пізніше або повідомте адміністратора.",
  AccessDenied: "Доступ заборонено.",
  Verification: "Посилання для входу застаріло або вже використане.",
  OAuthAccountNotLinked: "Цей email вже пов'язаний з іншим способом входу.",
  OAuthCallback: "Не вдалося завершити вхід через Google. Спробуйте ще раз.",
  OAuthSignin: "Не вдалося почати вхід через Google. Спробуйте ще раз.",
  Default: "Не вдалося увійти. Спробуйте ще раз.",
};

/** A friendly Ukrainian message for an Auth.js `error` search param, or null if there isn't one. */
const AUTH_ERROR_MESSAGES_EN: Record<string, string> = {
  Configuration: "Sign-in is misconfigured on the server. Try again later or let an admin know.",
  AccessDenied: "Access denied.",
  Verification: "The sign-in link has expired or was already used.",
  OAuthAccountNotLinked: "This email is already linked to a different sign-in method.",
  OAuthCallback: "Couldn't finish signing in with Google. Please try again.",
  OAuthSignin: "Couldn't start signing in with Google. Please try again.",
  Default: "Couldn't sign in. Please try again.",
};

export function authErrorMessage(code: string | undefined, locale: Locale = "uk"): string | null {
  if (!code) return null;
  const messages = locale === "en" ? AUTH_ERROR_MESSAGES_EN : AUTH_ERROR_MESSAGES;
  return messages[code] ?? messages.Default;
}
