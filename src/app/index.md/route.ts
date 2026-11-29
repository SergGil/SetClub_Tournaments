import { buildHomeMarkdown } from "@/lib/agent-markdown";
import { buildHomeFaq } from "@/lib/home-about";
import { getContentLastUpdatedAt, getHomeStats } from "@/lib/queries/home-stats";
import { getTennisPrices } from "@/lib/queries/tennis-pricing";
import { getSiteUrl } from "@/lib/site";

// Reads live stats - and the CI build has no real database to prerender against.
export const dynamic = "force-dynamic";

/**
 * The homepage as Markdown, for AI agents. Reached directly at /index.md or
 * via `/` when the Accept header prefers Markdown (src/proxy.ts) - which is
 * why it says `Vary: Accept`. The canonical Link
 * points search engines back at the HTML homepage so this copy isn't indexed
 * as a duplicate of it.
 */
export async function GET() {
  const [stats, updatedAt, prices] = await Promise.all([
    getHomeStats(),
    getContentLastUpdatedAt(),
    getTennisPrices(),
  ]);
  const siteUrl = getSiteUrl();
  const faq = buildHomeFaq(prices);

  return new Response(buildHomeMarkdown({ siteUrl, stats, updatedAt, faq }), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      Link: `<${siteUrl}/>; rel="canonical"`,
    },
  });
}
