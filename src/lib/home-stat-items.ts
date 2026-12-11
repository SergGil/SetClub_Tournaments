import type { Locale } from "@/lib/i18n/locale";
import { DIRECTION_FORMS, MATCH_FORMS, PLAYER_FORMS, pluralize, TOURNAMENT_FORMS } from "@/lib/pluralize";
import type { HomeStats } from "@/lib/queries/home-stats";

// Static, not a DB fact - the club has exactly 3 public directions (Tennis/
// Coffee/Padel, AdminDomain enum), no table to count that against.
const CLUB_DIRECTIONS = 3;

/**
 * Value + label pairs for the homepage stats strip (HomeStats) and its
 * Markdown copy (agent-markdown.ts). The label's word has to agree with its
 * own count (22 турніри, not "22 турнірів" - see pluralizeUk) - hardcoding
 * one plural form broke for every count outside the "5+" bucket (e.g.
 * showed "43 ГРАВЦІВ" instead of "43 ГРАВЦІ").
 */
export function homeStatItems(stats: HomeStats, locale: Locale = "uk"): { value: number; label: string }[] {
  if (locale === "en") {
    return [
      { value: stats.tournamentsCount, label: `${pluralize(stats.tournamentsCount, TOURNAMENT_FORMS, "en")} played` },
      { value: stats.playersCount, label: `${pluralize(stats.playersCount, PLAYER_FORMS, "en")} in the club` },
      { value: stats.matchesCount, label: `${pluralize(stats.matchesCount, MATCH_FORMS, "en")} on record` },
      { value: CLUB_DIRECTIONS, label: `club ${pluralize(CLUB_DIRECTIONS, DIRECTION_FORMS, "en")}` },
    ];
  }
  return [
    { value: stats.tournamentsCount, label: `${pluralize(stats.tournamentsCount, TOURNAMENT_FORMS)} зіграно` },
    { value: stats.playersCount, label: `${pluralize(stats.playersCount, PLAYER_FORMS)} у клубі` },
    { value: stats.matchesCount, label: `${pluralize(stats.matchesCount, MATCH_FORMS)} у базі` },
    { value: CLUB_DIRECTIONS, label: `${pluralize(CLUB_DIRECTIONS, DIRECTION_FORMS)} клубу` },
  ];
}
