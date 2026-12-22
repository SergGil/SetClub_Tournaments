import { getSiteUrl } from "@/lib/site";

// No DB reads, so prerendered at build (as the robots.ts this replaced was).
export const dynamic = "force-static";

/** What every crawler is told, Googlebot included. */
const SHARED_RULES = [
  "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
  "Allow: /",
  "Disallow: /admin",
  "Disallow: /api",
];

/**
 * Crawlers of SEO tools (Semrush, Ahrefs, Majestic). They build backlink and
 * keyword databases for the tools' subscribers and send the club no visitors,
 * so the whole site is off limits to them. Listed by the product token each
 * one honours.
 */
const SEO_TOOL_CRAWLERS = ["SemrushBot", "AhrefsBot", "MJ12bot"];

/**
 * A route handler rather than the robots.ts metadata convention, because
 * Next's MetadataRoute.Robots type has no room for `Content-Signal`
 * (contentsignals.org): the site's stated preference for how its content may
 * be used - search indexing, AI answers that quote it (ai-input) and model
 * training (ai-train). A preference, not access control.
 *
 * `/admin/*` is already behind a real auth check (src/app/admin/layout.tsx)
 * - disallowing it is crawler hygiene, not the access-control boundary
 * itself. `/api/*` (presign endpoints, the `/api/share/*` image generators,
 * NextAuth's own routes) isn't page content either.
 *
 * The player pages (`/players`, `/en/players`) are open to Googlebot only.
 * Every page here renders per request (docs/CACHE_COMPONENTS.md) and a
 * player's computes its stats, ratings and achievements, ~0.5 s of CPU each.
 * In December 2026 SEO and AI crawlers re-fetched them dozens of times a day,
 * which used most of the Vercel team's Hobby Active CPU (4 h in 30 days,
 * shared with another project). A crawler follows only the most specific
 * group naming it, so Googlebot's group repeats the shared rules.
 *
 * Consecutive User-Agent lines share the one group after them (RFC 9309).
 */
export function GET() {
  const body = [
    "User-Agent: Googlebot",
    ...SHARED_RULES,
    "",
    ...SEO_TOOL_CRAWLERS.map((agent) => `User-Agent: ${agent}`),
    "Disallow: /",
    "",
    "User-Agent: *",
    ...SHARED_RULES,
    "Disallow: /players",
    "Disallow: /en/players",
    "",
    `Sitemap: ${getSiteUrl()}/sitemap.xml`,
    "",
  ].join("\n");

  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
