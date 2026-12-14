import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";

/**
 * User agents that get page metadata (title, description, canonical,
 * hreflang) inside `<head>` instead of streamed into `<body>` - next.config.ts's
 * `htmlLimitedBots`. Next's own list plus Googlebot (docs/SEO.md, "Metadata
 * в <body>").
 *
 * Next streams metadata for every visitor its list doesn't name, Googlebot
 * included, on the grounds that Googlebot runs JavaScript. But on a page under
 * a `loading.tsx` whose `generateMetadata` reads the database (player
 * profiles, tournaments, news), `<head>` is flushed with the loading skeleton
 * before the query returns, and the tags land in `<body>`; React does not move
 * them afterwards, so they stay there in the rendered DOM too. Google accepts
 * `rel="canonical"` and hreflang only from `<head>`, so those pages had no
 * canonical as far as Google was concerned, and their filtered `?result=` /
 * `?opponent=` variants showed up as "Duplicate without user-selected
 * canonical".
 *
 * Only crawlers pay for this: Next waits for `generateMetadata` (one DB read)
 * before it starts their response. Browsers still get the skeleton at once.
 * Next's list is extended rather than copied, so its future additions still
 * apply; `Google-InspectionTool` (Search Console's live test) is already in
 * it, which is why the live test showed the canonical while the crawl did not.
 */
export const HTML_LIMITED_BOTS = new RegExp(`Googlebot|${HTML_LIMITED_BOT_UA_RE.source}`, "i");
