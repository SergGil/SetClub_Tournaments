/**
 * How long an entry under STATS_CACHE_TAG / PADEL_STATS_CACHE_TAG lives before
 * it is recomputed on its own. Every write that changes what those entries
 * hold expires the tag itself (expireCacheTag, src/lib/cache-invalidation.ts;
 * tests/lib/cache-invalidation.test.ts checks every action module for it), so
 * this is only a safety net, plus the clock for the rolling 52-week SET.club
 * window, which moves with time rather than with a write.
 *
 * It was 60 s. Crawlers open player pages minutes apart, so almost every view
 * found every entry stale and recomputed all of them in the background: the
 * club-wide rating rows, the rating replays behind the upset index, the
 * round-robin titles. Measured locally that added ~200-250 ms of CPU to a
 * profile view on top of its ~200 ms, and Vercel Hobby caps Active CPU at 4 h
 * a month (docs/CHANGELOG.md, 2026-12-21). An hour lets one recompute serve
 * the whole hour.
 */
export const STATS_CACHE_REVALIDATE_SECONDS = 60 * 60;
