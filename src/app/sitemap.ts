import type { MetadataRoute } from "next";

import { localizePath } from "@/lib/i18n/locale";
import { getTournamentsWithPhotosAcrossSports } from "@/lib/queries/photos";
import { playsSport } from "@/lib/player-sport";
import { getPlayers } from "@/lib/queries/players";
import { getPadelTournaments } from "@/lib/queries/padel-tournaments";
import { getNewsPosts } from "@/lib/queries/news";
import { getTournaments } from "@/lib/queries/tournaments";
import { getSiteUrl, PADEL_IS_PUBLIC } from "@/lib/site";

/**
 * Forces on-demand rendering, matching every other route in this app (see
 * ci.yml's `build` job comment) - without this, Next prerenders this route
 * eagerly at `next build` time and its DB queries below hit the CI build's
 * placeholder (non-existent) DATABASE_URL, failing the build.
 */
export const dynamic = "force-dynamic";

/**
 * `/admin/*` and everything under `/api/*` deliberately excluded (see
 * robots.txt/route.ts) - not page content, and `/admin` is behind auth anyway.
 * `/login` excluded too - nothing there worth a search result. `/padel/*`
 * only once padel opens to visitors (PADEL_IS_PUBLIC); until then those pages
 * are `noindex` anyway (src/app/padel/layout.tsx).
 */
const STATIC_ROUTES: { path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/tennis", changeFrequency: "weekly", priority: 0.8 },
  { path: "/tournaments", changeFrequency: "weekly", priority: 0.8 },
  { path: "/tennis/school", changeFrequency: "monthly", priority: 0.5 },
  { path: "/tennis/pricing", changeFrequency: "monthly", priority: 0.5 },
  { path: "/tennis/coaches", changeFrequency: "monthly", priority: 0.5 },
  { path: "/matches", changeFrequency: "daily", priority: 0.6 },
  { path: "/leaderboard", changeFrequency: "weekly", priority: 0.6 },
  { path: "/rating", changeFrequency: "weekly", priority: 0.6 },
  { path: "/players", changeFrequency: "weekly", priority: 0.6 },
  { path: "/news", changeFrequency: "weekly", priority: 0.6 },
  { path: "/gallery", changeFrequency: "weekly", priority: 0.5 },
  { path: "/coffee", changeFrequency: "monthly", priority: 0.5 },
  { path: "/padel", changeFrequency: "weekly", priority: 0.8 },
  { path: "/padel/tournaments", changeFrequency: "weekly", priority: 0.8 },
  { path: "/padel/matches", changeFrequency: "daily", priority: 0.6 },
  { path: "/padel/leaderboard", changeFrequency: "weekly", priority: 0.6 },
  { path: "/padel/rating", changeFrequency: "weekly", priority: 0.6 },
  { path: "/padel/players", changeFrequency: "weekly", priority: 0.5 },
];

/**
 * Every page in both languages (docs/I18N.md): the Ukrainian URL and its /en
 * twin, each listing the pair as hreflang alternates - the same uk / en /
 * x-default set the pages' own <link rel="alternate"> tags carry
 * (localeAlternates), so Google finds the English pages straight away.
 */
function withEnglish(entries: MetadataRoute.Sitemap, siteUrl: string): MetadataRoute.Sitemap {
  return entries.flatMap((entry) => {
    const path = entry.url.slice(siteUrl.length) || "/";
    const languages = { uk: entry.url, en: `${siteUrl}${localizePath(path, "en")}`, "x-default": entry.url };
    return [
      { ...entry, alternates: { languages } },
      { ...entry, url: languages.en, alternates: { languages } },
    ];
  });
}

function isPadelPath(path: string): boolean {
  return path === "/padel" || path.startsWith("/padel/");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const url = (path: string) => `${siteUrl}${path}`;

  const [tournaments, padelTournaments, players, newsPosts, { tournaments: galleryTournaments }] =
    await Promise.all([
      getTournaments(),
      PADEL_IS_PUBLIC ? getPadelTournaments() : [],
      getPlayers(),
      getNewsPosts(),
      getTournamentsWithPhotosAcrossSports(),
    ]);

  const staticRoutes = PADEL_IS_PUBLIC ? STATIC_ROUTES : STATIC_ROUTES.filter(({ path }) => !isPadelPath(path));

  const entries: MetadataRoute.Sitemap = [
    ...staticRoutes.map(({ path, changeFrequency, priority }) => ({
      url: url(path),
      changeFrequency,
      priority,
    })),
    ...tournaments.map((t) => ({
      url: url(`/tournaments/${t.id}`),
      lastModified: t.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...padelTournaments.map((t) => ({
      url: url(`/padel/tournaments/${t.id}`),
      lastModified: t.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...players
      .filter((p) => PADEL_IS_PUBLIC && playsSport(p, "PADEL"))
      .map((p) => ({
        url: url(`/padel/players/${p.id}`),
        changeFrequency: "weekly" as const,
        priority: 0.4,
      })),
    ...players.filter((p) => playsSport(p, "TENNIS")).map((p) => ({
      url: url(`/players/${p.id}`),
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
    ...newsPosts.map((post) => ({
      url: url(`/news/${post.id}`),
      lastModified: post.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...galleryTournaments.map((t) => ({
      url: url(t.sport === "PADEL" ? `/gallery/padel/${t.id}` : `/gallery/${t.id}`),
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
  ];
  return withEnglish(entries, siteUrl);
}
