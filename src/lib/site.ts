export const SITE_NAME = "SET.club";
// Was "місцевий тенісний клуб" (tennis-only) - stale since Coffee shipped
// and Padel became part of the club's public identity (home-footer.tsx's
// own "Теніс · Кава · Падел" tagline), not just an internal admin-only
// section. This string feeds every page's default <meta description> and
// social-preview og:description/twitter:description (see layout.tsx) - it's
// the first thing anyone sees sharing a bare link to the site.
// 2026-11-26: "тенісний клуб" is back at the front (the user wants search
// results to say what the club is), with coffee and padel still named, so
// it doesn't regress to the tennis-only wording above.
export const SITE_DESCRIPTION =
  "SET.club — тенісний клуб у м. Південне, Одеська обл.: ґрунтові корти, турніри, рейтинг гравців, кав'ярня та падел.";

/**
 * Other names Google may show for the site when it isn't confident enough in
 * SITE_NAME (WebSite.alternateName, structured-data.ts), most preferred
 * first. "SET club" without the dot, because "SET.club" also reads like the
 * unrelated domain set.club. The site's own host is appended at runtime as
 * the last resort Google's docs recommend - better than the platform name
 * ("Vercel") it shows for *.vercel.app sites it can't name.
 */
export const SITE_ALTERNATE_NAMES = ["SET club"];

export const SITE_PHONE = "+380 93 313 27 05";
export const SITE_PHONE_TEL = "tel:+380933132705";

export const INSTAGRAM_URL = "https://www.instagram.com/setclub.ua";
// See SOCIAL_PROFILES below for why the ?cid= form.
export const GOOGLE_MAPS_URL = "https://maps.google.com/?cid=4568471442672815895";

/**
 * The club's official profiles elsewhere - the homepage JSON-LD's
 * Organization.sameAs (structured-data.ts) and the llms.txt/Markdown contact
 * lists. Absolute URLs of accounts the club itself runs only; an AI/search
 * engine uses these to tie "SET.club" on this site to the same entity there.
 * SEO scanners want at least two - add Facebook etc. here once they exist.
 *
 * Google Maps is the club's place listing (shown there as "SET.kava"), linked
 * by its `?cid=` form rather than a copied /maps/place/... URL: the cid is the
 * listing's permanent id, so it keeps working after a rename or other edit
 * to the listing, and carries no camera position or tracking parameters.
 */
export const SOCIAL_PROFILES: readonly { label: string; url: string }[] = [
  { label: "Instagram", url: INSTAGRAM_URL },
  { label: "Google Maps", url: GOOGLE_MAPS_URL },
];

/**
 * The site's one public address (no trailing slash). The apex setclub.love
 * 308-redirects here (Vercel domain settings) and so does the old
 * set-club.vercel.app (next.config.ts), so canonical URLs and the sitemap must
 * name this host, not one of those. Also the Google OAuth redirect URI's host
 * (Google Cloud → Credentials → "Web client 1"), so a domain change means
 * updating both.
 */
export const PRODUCTION_ORIGIN = "https://www.setclub.love";

/** Shown on share cards (card-chrome.tsx) - the short, typeable form. */
export const SITE_DISPLAY_HOST = "setclub.love";

/**
 * Canonical origin - for metadataBase (src/app/layout.tsx) and the absolute
 * URLs sitemap.ts/robots.txt/llms.txt/index.md must emit. PRODUCTION_ORIGIN on
 * every Vercel deployment (previews too, so their metadata still points at
 * production), localhost for `next dev`/a local `next build`.
 *
 * Not Vercel's `VERCEL_PROJECT_PRODUCTION_URL`, which this used until the
 * custom domain arrived: Vercel fills it with the *shortest* production
 * domain, i.e. the apex setclub.love that only redirects - a sitemap and
 * canonical full of redirecting URLs.
 */
export function getSiteUrl(): string {
  return process.env.VERCEL ? PRODUCTION_ORIGIN : "http://localhost:3000";
}

export const NAV_LINKS = [
  // exact: true so this doesn't stay lit up as "active" on every other Tennis
  // page too (all of them start with "/", which itself isn't a prefix issue,
  // but /tennis/pricing and /tennis/coaches below DO start with "/tennis" -
  // see useIsActive in nav-links.tsx). Also the fix for "no way back to the
  // /tennis hub screen from e.g. /tournaments without going through the
  // triple-split homepage first" (docs/HOMEPAGE.md).
  { href: "/tennis", label: "Теніс", exact: true },
  { href: "/tennis/school", label: "Школа" },
  { href: "/tennis/pricing", label: "Ціни" },
  { href: "/tennis/coaches", label: "Тренери" },
  { href: "/tournaments", label: "Турніри" },
  { href: "/matches", label: "Матчі" },
  { href: "/leaderboard", label: "Статистика" },
  { href: "/rating", label: "Рейтинг" },
  { href: "/players", label: "Гравці" },
  { href: "/news", label: "Новини" },
  { href: "/gallery", label: "Фото" },
] as const;

// /news and /gallery are club-wide, not Tennis-specific (/gallery already
// merges Tennis + Padel tournament photos into one feed - see
// getTournamentsWithPhotosAcrossSports in src/lib/queries/photos.ts) - every
// hub's nav links to both, not just Tennis's. Tagged with a `?hub=` marker
// (read back by useSectionLinks in nav-links.tsx) so following one from
// Coffee/Padel keeps that hub's own nav list showing instead of silently
// falling back to the Tennis one just because /news and /gallery aren't
// under a /coffee or /padel path prefix themselves.

// /coffee is its own hub (docs/HOMEPAGE.md), unrelated to the Tennis nav
// above - it gets a single self-link plus the two club-wide sections instead
// of the full Tennis link set.
export const COFFEE_NAV_LINKS = [
  { href: "/coffee", label: "Меню" },
  { href: "/news?hub=coffee", label: "Новини" },
  { href: "/gallery?hub=coffee", label: "Фото" },
] as const;
// Padel now has its own Tournaments/Matches/Statistics/Rating pages, mirroring
// the Tennis nav - see nav.tsx's hasPadelAdminAccess gate, which still keeps
// this whole list empty for everyone who isn't a superadmin/Padel-domain admin.
export const PADEL_NAV_LINKS = [
  // Same "exact" reasoning as "/tennis" above - without it, this would show
  // active on every /padel/* subpage (they all start with "/padel").
  { href: "/padel", label: "Падел", exact: true },
  { href: "/padel/tournaments", label: "Турніри" },
  { href: "/padel/matches", label: "Матчі" },
  { href: "/padel/leaderboard", label: "Статистика" },
  { href: "/padel/rating", label: "Рейтинг" },
  { href: "/padel/players", label: "Гравці" },
  { href: "/news?hub=padel", label: "Новини" },
  { href: "/gallery?hub=padel", label: "Фото" },
] as const;

export const ADMIN_NAV_LINK = { href: "/admin", label: "Адмін-панель" } as const;

/**
 * Padel isn't open to visitors yet: its nav is admin-only (nav.tsx) and
 * /padel shows a placeholder. Its other pages still render for anyone with
 * the link, nearly empty, so while this is false they're kept out of search:
 * left out of the sitemap (sitemap.ts) and `noindex` for the whole /padel
 * section (src/app/padel/layout.tsx). Search Console listed them as
 * "Discovered - currently not indexed" (docs/SEO.md). When padel opens, set
 * this to true along with un-gating PADEL_NAV_LINKS.
 */
export const PADEL_IS_PUBLIC: boolean = false;
