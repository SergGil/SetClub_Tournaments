import type { DoublesRatingRow, SinglesRatingRow } from "./engine";
import { buildDoublesRatingCard, buildSinglesRatingCard } from "./player-rating-cards";
import type { RatingCardData } from "./player-rating-cards";
import type { SetClubPointsRow } from "./placement";
import type { RatingHistoryPoint } from "./ratings-data";

/**
 * The club-wide part of a profile's "Рейтинг клубу" block for ONE sport/pool: every list it
 * reads except the player's own history. None of it depends on which player is viewed, so each
 * sport's data file computes it once and caches it across requests (getPoolRatingSummary in
 * ratings-data.ts, getPadelPoolRatingSummary in padel-ratings-data.ts). The rank-change trends
 * are plain objects, not Maps, because unstable_cache stores its result as JSON and
 * JSON.stringify turns a Map into "{}".
 */
export type PoolRatingSummary = {
  singlesRatings: SinglesRatingRow[];
  doublesRatings: DoublesRatingRow[];
  singlesSetClubPoints: SetClubPointsRow[];
  doublesSetClubPoints: SetClubPointsRow[];
  singlesRatingsTrend: Record<string, number>;
  doublesRatingsTrend: Record<string, number>;
  singlesSetClubTrend: Record<string, number>;
  doublesSetClubTrend: Record<string, number>;
};

/**
 * Everything a profile page's "Рейтинг клубу" block needs for ONE sport/pool: the pool's cached
 * summary plus the player's own rating history. One shared builder keeps the card/rank-map logic
 * identical for both sports and both pools.
 */
export type PlayerRatingSource = PoolRatingSummary & {
  singlesHistory: RatingHistoryPoint[];
  doublesHistory: RatingHistoryPoint[];
};

function trendMap(trend: Record<string, number>): Map<string, number> {
  return new Map(Object.entries(trend));
}

export type PlayerRatingSection = {
  singlesCard: RatingCardData | null;
  doublesCard: RatingCardData | null;
  singlesHistory: RatingHistoryPoint[];
  doublesHistory: RatingHistoryPoint[];
  /** Match cards show SET.club rank, not the Glicko-2/OpenSkill number on the rating cards. */
  singlesRankById: Record<string, number>;
  doublesRankById: Record<string, number>;
};

export function buildPlayerRatingSection(playerId: string, source: PlayerRatingSource): PlayerRatingSection {
  return {
    singlesCard: buildSinglesRatingCard(
      playerId,
      source.singlesRatings,
      trendMap(source.singlesRatingsTrend),
      source.singlesSetClubPoints,
      trendMap(source.singlesSetClubTrend),
    ),
    doublesCard: buildDoublesRatingCard(
      playerId,
      source.doublesRatings,
      trendMap(source.doublesRatingsTrend),
      source.doublesSetClubPoints,
      trendMap(source.doublesSetClubTrend),
    ),
    singlesHistory: source.singlesHistory,
    doublesHistory: source.doublesHistory,
    singlesRankById: Object.fromEntries(source.singlesSetClubPoints.map((r, i) => [r.playerId, i + 1])),
    doublesRankById: Object.fromEntries(source.doublesSetClubPoints.map((r, i) => [r.playerId, i + 1])),
  };
}

/** For a pool the player has no matches in (e.g. the women's pool for a player who never played a women's tournament) - renders nothing and ranks nobody. */
export const EMPTY_PLAYER_RATING_SECTION: PlayerRatingSection = {
  singlesCard: null,
  doublesCard: null,
  singlesHistory: [],
  doublesHistory: [],
  singlesRankById: {},
  doublesRankById: {},
};
