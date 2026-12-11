import type { Metadata } from "next";

import { LoadMore } from "@/components/load-more";
import { MatchesFilters, type StatusFilterSelection } from "@/components/matches-filters";
import { MatchSummary } from "@/components/match-summary";
import { PageHeroGlow } from "@/components/page-hero-glow";
import { formatDateUTC, formatWeekdayUTC } from "@/lib/date-format";
import { localeAlternates } from "@/lib/i18n/seo";
import type { Locale } from "@/lib/i18n/locale";
import { getTranslator } from "@/lib/i18n/server";
import { parseShowParam } from "@/lib/load-more";
import { matchCalendarDay } from "@/lib/match-order";
import { countLabel, MATCH_FORMS } from "@/lib/pluralize";
import { displayName } from "@/lib/player-display";
import { getMatchesPage, MATCH_STATUS_FILTER_VALUES, MATCHES_PAGE_SIZE } from "@/lib/queries/matches";
import type { MatchWithDetails } from "@/lib/queries/matches";
import { getPlayers } from "@/lib/queries/players";
import { getWomensOnlyTournamentIds } from "@/lib/queries/tournaments";
import { buildMatchPreview } from "@/lib/rating/match-preview";
import {
  getDoublesRatings,
  getDoublesSetClubPoints,
  getSinglesRatings,
  getSinglesSetClubPoints,
  ROLLING_SEASON,
} from "@/lib/rating/ratings-data";
import type { RatingScope } from "@/lib/rating/ratings-data";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Матчі", "Matches"), alternates: localeAlternates("/matches", locale) };
}

const DATE_PARAM_RE = /^\d{4}-\d{2}-\d{2}$/;

// UTC to match the timeZone the header itself is formatted in (see
// weekdayLabel below) and matchDayFilter's own UTC-day convention in
// lib/queries/matches.ts - not for hydration-safety here (this page has no
// client boundary above these headers), just consistency.

function weekdayLabel(date: Date, locale: Locale): string {
  const weekday = formatWeekdayUTC(date, locale);
  return weekday.charAt(0).toUpperCase() + weekday.slice(1);
}

/**
 * Chunks consecutive matches sharing the same calendar day - `matches` is
 * already sorted newest-first (getMatchesPage), so same-day matches are
 * always adjacent and a single linear pass is enough, no need to bucket by
 * key first. Falls back to `createdAt` for matches with no `scheduledDate`,
 * the same convention `matchDayFilter` uses for the date filter.
 */
function groupMatchesByDay(matches: MatchWithDetails[], locale: Locale) {
  const groups: { key: string; label: string; matches: MatchWithDetails[] }[] = [];
  for (const match of matches) {
    // matchCalendarDay: the Kyiv day for a match with no scheduledDate, so it
    // lands under the same header the ordering and the date filter put it.
    const key = matchCalendarDay(match);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.matches.push(match);
    } else {
      const day = new Date(`${key}T00:00:00.000Z`);
      groups.push({ key, label: `${weekdayLabel(day, locale)}, ${formatDateUTC(day)}`, matches: [match] });
    }
  }
  return groups;
}

/**
 * Ratings/SET.club points for one rating pool (see RatingScope) - called
 * once for "general" and once for "women" so each match's win-probability
 * preview and SET.club rank badge can read whichever pool that match's OWN
 * tournament actually belongs to, instead of always the general pool (see
 * docs/RATING.md).
 */
async function fetchMatchesRatingData(scope: RatingScope) {
  const [singlesRatings, doublesRatings, singlesSetClubPoints, doublesSetClubPoints] = await Promise.all([
    getSinglesRatings(scope),
    getDoublesRatings(scope),
    getSinglesSetClubPoints(ROLLING_SEASON, scope),
    getDoublesSetClubPoints(ROLLING_SEASON, scope),
  ]);
  return {
    singlesRatingById: new Map(singlesRatings.map((r) => [r.playerId, r.rating])),
    doublesRatingById: new Map(doublesRatings.map((r) => [r.playerId, r.rating])),
    singlesPointsById: new Map(singlesSetClubPoints.map((r) => [r.playerId, r.points])),
    doublesPointsById: new Map(doublesSetClubPoints.map((r) => [r.playerId, r.points])),
    singlesRankById: Object.fromEntries(singlesSetClubPoints.map((r, i) => [r.playerId, i + 1])),
    doublesRankById: Object.fromEntries(doublesSetClubPoints.map((r, i) => [r.playerId, i + 1])),
  };
}

function buildShowMoreHref(
  shown: number,
  playerId: string | undefined,
  date: string | undefined,
  status: StatusFilterSelection,
): string {
  const params = new URLSearchParams();
  if (playerId) params.set("player", playerId);
  if (date) params.set("date", date);
  params.set("status", status);
  params.set("show", String(shown));
  return `/matches?${params.toString()}`;
}

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; player?: string; date?: string; status?: string }>;
}) {
  const { show: showParam, player: playerParam, date: dateParam, status: statusParam } =
    await searchParams;
  const { locale, t } = await getTranslator();
  const [players, generalRatingData, womensOnlyTournamentIds] = await Promise.all([
    getPlayers(),
    fetchMatchesRatingData("general"),
    getWomensOnlyTournamentIds(),
  ]);

  const playerId = playerParam && players.some((p) => p.id === playerParam) ? playerParam : undefined;
  const date = dateParam && DATE_PARAM_RE.test(dateParam) ? dateParam : undefined;
  // No status param (or an unrecognized one) shows every status by default -
  // only an explicit "?status=SCHEDULED"/"?status=COMPLETED" narrows it.
  const selectedStatus: StatusFilterSelection =
    MATCH_STATUS_FILTER_VALUES.find((v) => v === statusParam) ?? "ALL";
  const status = selectedStatus === "ALL" ? undefined : selectedStatus;
  const shown = parseShowParam(showParam, MATCHES_PAGE_SIZE);

  const { matches, total } = await getMatchesPage(shown, { playerId, date, status });
  // The women's pool only matters for matches in women-only tournaments - computing it (four
  // fetches + replays) for a feed that has none, which is nearly always, is wasted work.
  const womenRatingData = matches.some((m) => womensOnlyTournamentIds.has(m.tournament.id))
    ? await fetchMatchesRatingData("women")
    : generalRatingData;
  const hasFilter = Boolean(playerId || date || statusParam);
  const dayGroups = groupMatchesByDay(matches, locale);

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow />

      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Матчі", "Matches")}
        </h1>
        <p className="text-sm text-foreground/80">{countLabel(total, MATCH_FORMS, locale)}</p>
      </div>

      <MatchesFilters
        players={players.map((p) => ({ id: p.id, name: displayName(p) }))}
        selectedPlayerId={playerId}
        selectedDate={date}
        selectedStatus={selectedStatus}
      />

      <div className="flex flex-col gap-2">
        {dayGroups.map((group) => (
          <div key={group.key} className="flex flex-col gap-2">
            {dayGroups.length > 1 && (
              <h2 className="sticky top-0 z-10 bg-background/95 py-1.5 text-sm font-medium text-muted-foreground backdrop-blur-sm">
                {group.label}
              </h2>
            )}
            {group.matches.map((match) => {
              // Each match reads whichever rating pool its OWN tournament
              // actually belongs to (docs/RATING.md), not always the general
              // pool - this feed mixes matches from both.
              const ratingData = womensOnlyTournamentIds.has(match.tournament.id) ? womenRatingData : generalRatingData;
              return (
                <MatchSummary
                  locale={locale}
                  key={match.id}
                  match={match}
                  preview={
                    match.status === "SCHEDULED"
                      ? buildMatchPreview(
                          match,
                          ratingData.singlesRatingById,
                          ratingData.doublesRatingById,
                          ratingData.singlesPointsById,
                          ratingData.doublesPointsById,
                        )
                      : undefined
                  }
                  singlesRankById={ratingData.singlesRankById}
                  doublesRankById={ratingData.doublesRankById}
                />
              );
            })}
          </div>
        ))}
        {matches.length === 0 && (
          <p className="text-foreground/80">
            {hasFilter
              ? t("Немає матчів за цим фільтром.", "No matches match this filter.")
              : t("Ще немає жодного матчу.", "No matches yet.")}
          </p>
        )}
      </div>

      <LoadMore
        shown={matches.length}
        total={total}
        href={buildShowMoreHref(shown + MATCHES_PAGE_SIZE, playerId, date, selectedStatus)}
        label={t(
          `Показано ${matches.length} з ${countLabel(total, MATCH_FORMS)}`,
          `Showing ${matches.length} of ${countLabel(total, MATCH_FORMS, locale)}`,
        )}
      />
    </div>
  );
}
