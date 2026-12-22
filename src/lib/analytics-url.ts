import { stripLocale } from "@/lib/i18n/locale";

/**
 * What Vercel Web Analytics and Speed Insights may record about a page: its
 * address without the query string and hash (search text, callbackUrl), or null
 * for a page that isn't counted at all:
 *  - /admin: a couple of admins' own work, which would only use up the free
 *    plan's events (both sites share 10,000 Speed Insights events per 30 days);
 *  - any host but the site's own: Vercel's headless browser opens every
 *    deployment's set-club-<hash>.vercel.app address right after a push.
 */
export function analyticsUrl(href: string, siteHost: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.host !== siteHost) return null;
  const path = stripLocale(url.pathname);
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  return url.origin + url.pathname;
}
