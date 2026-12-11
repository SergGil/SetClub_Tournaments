"use client";

import Link from "@/components/localized-link";

import { HorizontalScroller } from "@/components/horizontal-scroller";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/lib/i18n/client";
import { displayName, retiredLabel } from "@/lib/player-display";
import type { MatchWithDetails } from "@/lib/queries/matches";
import { cn } from "@/lib/utils";

const MATCH_TYPE_LABEL = { SINGLES: "1×1", DOUBLES: "2×2" } as const;
const MATCH_TYPE_VARIANT = { SINGLES: "accent", DOUBLES: "teal" } as const;

/**
 * Winner-perspective names (one per teammate, not joined - so a long partner
 * name truncates on its own line instead of hiding the other teammate) and
 * per-set score. A 7-6/6-7 set also carries each side's own breaker points,
 * shown as a superscript next to that side's games - same convention as
 * MatchSummary's SetScore.
 */
function winnerLoserSummary(match: MatchWithDetails) {
  const winnerSide = match.winnerSide as "A" | "B";
  const loserSide = winnerSide === "A" ? "B" : "A";
  const winners = match.players
    .filter((p) => p.side === winnerSide)
    .map((p) => ({ playerId: p.playerId, name: displayName(p.player) }));
  const losers = match.players
    .filter((p) => p.side === loserSide)
    .map((p) => ({ playerId: p.playerId, name: displayName(p.player), gender: p.player.gender }));
  const sets = match.sets.map((set) => {
    const aWon = winnerSide === "A";
    return {
      winnerGames: aWon ? set.sideAGames : set.sideBGames,
      loserGames: aWon ? set.sideBGames : set.sideAGames,
      winnerTiebreak: aWon ? set.tiebreakSideAPoints : set.tiebreakSideBPoints,
      loserTiebreak: aWon ? set.tiebreakSideBPoints : set.tiebreakSideAPoints,
    };
  });
  return { winners, losers, sets };
}

/** One side's games in one set - green when it won that set, red when it lost, plain on a tie (a retired match's unfinished set). Same colors as MatchSummary's SetScore. */
function SetGames({ games, otherGames, tiebreak }: { games: number; otherGames: number; tiebreak: number | null }) {
  return (
    <span
      className={cn(
        games > otherGames && "text-emerald-600 dark:text-emerald-400",
        games < otherGames && "text-red-600 dark:text-red-500",
      )}
    >
      {games}
      {tiebreak != null && <sup className="ml-px text-muted-foreground">{tiebreak}</sup>}
    </span>
  );
}

// Explicit UTC extraction, not toLocaleDateString: this whole component is
// a Client Component (it hydrates) - toLocaleDateString would format using
// the server's local timezone during SSR but the browser's local timezone
// during hydration, producing a mismatched string whenever those differ
// (e.g. Vercel's UTC vs. a Ukraine-timezone visitor). Same fix as
// RatingHistoryChart's dateLabel on the player profile.
function shortDateLabel(date: Date) {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}.${month}`;
}

function ResultTile({ match }: { match: MatchWithDetails }) {
  const { winners, losers, sets } = winnerLoserSummary(match);
  const locale = useLocale();
  return (
    <Link
      href={`/tournaments/${match.tournament.id}`}
      className="flex w-44 shrink-0 snap-start scroll-ml-3 flex-col gap-2 rounded-lg border bg-card p-3 text-xs transition-colors hover:border-primary"
    >
      <div className="flex items-center justify-between">
        <Badge variant={MATCH_TYPE_VARIANT[match.matchType]}>{MATCH_TYPE_LABEL[match.matchType]}</Badge>
        {(match.scheduledDate ?? match.completedAt) && (
          <span className="text-muted-foreground">
            {shortDateLabel(match.scheduledDate ?? match.completedAt!)}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <div>
          {winners.map((p) => (
            <p key={p.playerId} className="truncate font-medium">
              {p.name}
            </p>
          ))}
        </div>
        <div>
          {losers.map((p) => (
            <p key={p.playerId} className="truncate text-muted-foreground">
              {p.name}
            </p>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="flex gap-1 tabular-nums text-muted-foreground">
          {sets.map((set, i) => (
            <span key={i}>
              <SetGames games={set.winnerGames} otherGames={set.loserGames} tiebreak={set.winnerTiebreak} />:
              <SetGames games={set.loserGames} otherGames={set.winnerGames} tiebreak={set.loserTiebreak} />
            </span>
          ))}
        </p>
        {(match.retired || match.walkover) && (
          <Badge variant="warning">{match.walkover ? (locale === "en" ? "Walkover" : "Технічна поразка") : retiredLabel(losers, locale)}</Badge>
        )}
      </div>
    </Link>
  );
}

export function ResultsCarousel({ matches }: { matches: MatchWithDetails[] }) {
  return (
    <HorizontalScroller>
      {matches.map((match) => (
        <ResultTile key={match.id} match={match} />
      ))}
    </HorizontalScroller>
  );
}
