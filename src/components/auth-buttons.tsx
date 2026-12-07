import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth";
import { safeCallbackPath } from "@/lib/safe-redirect";

/**
 * The redirect target travels as a form field, not in the action's closure.
 * An inline server action that captures a variable gets it encrypted into the
 * page (a hidden `$ACTION_…` input and the RSC payload) as a fresh base64
 * string on every request. This button sits in the nav on every page, and
 * Googlebot read that `/`-containing ciphertext as a link - Search Console
 * listed the results under "Not found (404)" (docs/SEO.md, "Search Console:
 * індексування"). A form field comes from the browser, so it goes through
 * safeCallbackPath, just like /login's query string.
 */
export function SignInButton({ callbackUrl }: { callbackUrl?: string }) {
  return (
    <form
      action={async (formData: FormData) => {
        "use server";
        const target = formData.get("callbackUrl");
        await signIn("google", { redirectTo: safeCallbackPath(typeof target === "string" ? target : undefined) });
      }}
    >
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? "/"} />
      <Button type="submit">Увійти через Google</Button>
    </form>
  );
}
