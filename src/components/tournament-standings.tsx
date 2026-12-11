import { TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

import Link from "@/components/localized-link";
import { ShareResultButton } from "@/components/share-result-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from "@/components/ui/table";
import { translateLabel } from "@/lib/i18n/data-labels";
import { translator } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";
import type {
  PlacedStandingsRow,
  StandingsGroup,
  StandingsRow,
  TournamentStandingsResult,
} from "@/lib/tournament-standings";
import { cn } from "@/lib/utils";

// The seeded-split's two groups keep their original Gold/Silver colors;
// admin-assigned "Група N" groups get a plain heading (there isn't a
// meaningful color per group number).
const SEED_GROUP_STYLE: Record<string, { dot: string; text: string }> = {
  "Gold (сіяні)": { dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
  "Silver (несіяні)": { dot: "bg-slate-400", text: "text-slate-500 dark:text-slate-400" },
};

/**
 * The "Гравець" cell's content, shared by both tables below: a doubles team
 * as one link per player (`members` - "Іван / Петро", each to their own
 * profile), a single player as one link (`href`), anything else (a team
 * name on the ties table) as plain text. For a team the trophy sits after
 * the names rather than inside one of the two links.
 */
function RowLabel({ row, trophy, locale }: { row: StandingsRow; trophy: boolean; locale: Locale }) {
  const label = translateLabel(row.label, locale);
  const trophyIcon = trophy ? (
    <TrophyIcon className="size-3.5 shrink-0 text-amber-500" aria-label={locale === "en" ? "Winner" : "Переможець"} />
  ) : null;
  if (row.members && row.members.length > 0) {
    return (
      <span className="flex flex-wrap items-center gap-x-1.5">
        <span>
          {row.members.map((member, i) => (
            <span key={member.href}>
              {i > 0 && " / "}
              <Link href={member.href} className="hover:underline">
                {member.label}
              </Link>
            </span>
          ))}
        </span>
        {trophyIcon}
      </span>
    );
  }
  if (row.href) {
    return (
      <Link href={row.href} className="flex items-center gap-1.5 hover:underline">
        {label}
        {trophyIcon}
      </Link>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      {label}
      {trophyIcon}
    </span>
  );
}

export function TournamentStandings({
  rows,
  showWinner,
  roundRobinDone = false,
  hasPlayoffFinal = false,
  emptyMessage,
  locale = "uk",
}: {
  rows: StandingsRow[];
  /** Highlight the top row as the winner (only meaningful once the tournament is COMPLETED). */
  showWinner: boolean;
  /**
   * A round robin (this whole table, or one Gold/Silver bracket of it) can be
   * fully played - every row having faced every other row - before an admin
   * gets around to flipping the tournament's own status to COMPLETED. Callers
   * compute this from actual head-to-head results (see isRoundRobinComplete)
   * rather than match counts alone, since a duplicate match between the same
   * two rows could otherwise satisfy a count-only check.
   */
  roundRobinDone?: boolean;
  /** A Фінал playoff match decides the champion on its own - suppresses this table's trophy even if showWinner/roundRobinDone would otherwise show it, since the round-robin leader isn't necessarily who won the final. */
  hasPlayoffFinal?: boolean;
  emptyMessage?: string;
  /** The page's language (docs/I18N.md). */
  locale?: Locale;
}) {
  const t = translator(locale);
  const hasWinner =
    !hasPlayoffFinal && (showWinner || roundRobinDone) && rows.length > 0 && rows[0].wins > 0;

  if (rows.length === 0) {
    return (
      <p className="text-sm text-foreground/80">
        {emptyMessage ?? t("Учасників ще не додано.", "No participants yet.")}
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      {/* table-fixed + explicit widths on every column - each group renders
          as its own separate <table>, so with the default auto layout every
          one sizes its "Гравець" column to its own longest name, shifting
          the numeric columns out of alignment between stacked group tables
          further down the page. Fixed widths keep every group's columns at
          the same position regardless of what names happen to be in it. */}
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">#</TableHead>
            <TableHead className="sticky left-0 z-10 w-40 bg-card">{t("Гравець", "Player")}</TableHead>
            <TableHead className="w-16 text-right">{t("Матчів", "Played")}</TableHead>
            <TableHead className="w-16 text-right">{t("Перемог", "Won")}</TableHead>
            <TableHead className="w-16 text-right">{t("Поразок", "Lost")}</TableHead>
            <TableHead className="w-14 text-right">{t("Очки", "Pts")}</TableHead>
            <TableHead className="w-16 text-right">{t("Геймів", "Games")}</TableHead>
            <TableHead className="w-20 text-right">{t("% перемог", "Win %")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={row.key} className={cn("group", index === 0 && hasWinner && "bg-amber-500/5")}>
              <TableCell className="text-muted-foreground">{index + 1}</TableCell>
              <TableRowHeader
                className={cn(
                  "sticky left-0 z-10 w-40 font-medium whitespace-normal break-words group-hover:bg-muted/50",
                  index === 0 && hasWinner
                    ? "bg-[color-mix(in_oklch,var(--color-amber-500)_5%,var(--card))]"
                    : "bg-card",
                )}
              >
                <RowLabel row={row} trophy={index === 0 && hasWinner} locale={locale} />
              </TableRowHeader>
              <TableCell className="text-right tabular-nums">{row.matchesPlayed}</TableCell>
              <TableCell className="text-right tabular-nums">{row.wins}</TableCell>
              <TableCell className="text-right tabular-nums">{row.losses}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">{row.points}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">
                {row.gamesWon}:{row.gamesLost}
              </TableCell>
              <TableCell className="text-right tabular-nums">{row.winPct}%</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * A single table ranked by an externally-decided tournament place (1-12),
 * not by live win/loss counts - see TournamentStandingsResult's "placed"
 * mode. Deliberately has no "Очки" column (unlike TournamentStandings): the
 * place comes from the playoff path, not from points, so a points figure here
 * would contradict the order (e.g. 8 points sitting below 4). A row's place
 * shows "—" until its bracket path is decided; the champion trophy only appears once the whole placement is `complete`
 * (unlike TournamentStandings' own trophy, which can show mid-tournament
 * once a round robin's own results already crown a leader).
 */
function PlacedTournamentStandings({
  rows,
  complete,
  locale,
}: {
  rows: PlacedStandingsRow[];
  complete: boolean;
  locale: Locale;
}) {
  const t = translator(locale);
  if (rows.length === 0) {
    return <p className="text-sm text-foreground/80">{t("Учасників ще не додано.", "No participants yet.")}</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">{t("Місце", "Place")}</TableHead>
            <TableHead className="sticky left-0 z-10 w-40 bg-card">{t("Гравець", "Player")}</TableHead>
            <TableHead className="w-16 text-right">{t("Матчів", "Played")}</TableHead>
            <TableHead className="w-16 text-right">{t("Перемог", "Won")}</TableHead>
            <TableHead className="w-16 text-right">{t("Поразок", "Lost")}</TableHead>
            <TableHead className="w-16 text-right">{t("Геймів", "Games")}</TableHead>
            <TableHead className="w-20 text-right">{t("% перемог", "Win %")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isWinner = complete && row.place === 1;
            return (
              <TableRow key={row.key} className={cn("group", isWinner && "bg-amber-500/5")}>
                <TableCell className="text-muted-foreground tabular-nums">{row.place ?? "—"}</TableCell>
                <TableRowHeader
                  className={cn(
                    "sticky left-0 z-10 w-40 font-medium whitespace-normal break-words group-hover:bg-muted/50",
                    isWinner
                      ? "bg-[color-mix(in_oklch,var(--color-amber-500)_5%,var(--card))]"
                      : "bg-card",
                  )}
                >
                  <RowLabel row={row} trophy={isWinner} locale={locale} />
                </TableRowHeader>
                <TableCell className="text-right tabular-nums">{row.matchesPlayed}</TableCell>
                <TableCell className="text-right tabular-nums">{row.wins}</TableCell>
                <TableCell className="text-right tabular-nums">{row.losses}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {row.gamesWon}:{row.gamesLost}
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.winPct}%</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * Wraps TournamentStandings, splitting into multiple labeled brackets when the
 * standings came back grouped that way - an admin-assigned 1-6 round-robin
 * group split and/or a seeded ("Gold") / unseeded ("Silver") split, matching
 * the singles randomizer's "За групами"/"За сіяністю" strategies. A tournament
 * can use either, or both at once (shown as two independent sections, each
 * with its own heading, one below the other). Each bracket is ranked (and
 * gets its own top-row trophy) independently of the others.
 */
/** "1. Іван, 2. Петро, 3. Олег — Підсумки турніру «Літній кубок»" for the Web Share text - see ShareResultButton's `shareText` prop doc. */
export function tournamentShareCaption(
  tournamentName: string,
  rows: PlacedStandingsRow[],
  locale: Locale = "uk",
): string {
  const podium = rows
    .filter((row) => row.place != null)
    .sort((a, b) => a.place! - b.place!)
    .slice(0, 3)
    .map((row) => `${row.place}. ${translateLabel(row.label, locale)}`)
    .join(", ");
  return locale === "en"
    ? `${podium} — final standings of “${tournamentName}”`
    : `${podium} — Підсумки турніру «${tournamentName}»`;
}

function PlacedTableHeading({
  tournamentId,
  tournamentName,
  rows,
  complete,
  sport = "TENNIS",
  locale,
}: {
  tournamentId?: string;
  tournamentName?: string;
  rows: PlacedStandingsRow[];
  complete: boolean;
  sport?: "TENNIS" | "PADEL";
  locale: Locale;
}) {
  const t = translator(locale);
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base font-semibold">{t("Підсумкова таблиця", "Final standings")}</h2>
      {complete && tournamentId && tournamentName && (
        <ShareResultButton
          card={{ kind: sport === "PADEL" ? "padel-tournament" : "tournament", id: tournamentId }}
          fileName={`set-club-tournament-${tournamentId}.png`}
          title={t("Поділитися підсумками турніру", "Share the tournament results")}
          shareText={tournamentShareCaption(tournamentName, rows, locale)}
        />
      )}
    </div>
  );
}

export function TournamentStandingsSection({
  standings,
  showWinner,
  hasPlayoffFinal = false,
  emptyMessage,
  renderGroupHeaderExtra,
  tournamentId,
  tournamentName,
  sport = "TENNIS",
  locale = "uk",
}: {
  standings: TournamentStandingsResult;
  showWinner: boolean;
  hasPlayoffFinal?: boolean;
  emptyMessage?: string;
  /** Admin-only slot rendered next to a group's heading (e.g. a delete button for a custom "Додаткові групи" entry, identifiable by `group.id`) - omitted entirely on the public tournament page, which doesn't pass this prop. */
  renderGroupHeaderExtra?: (group: StandingsGroup) => ReactNode;
  /** Needed to build the "Поділитися підсумками" share-card URL and its Web Share caption - omitted where a placed table can't occur (e.g. admin roster-editing views that don't render this section at all). */
  tournamentId?: string;
  tournamentName?: string;
  /** Picks the share-card API route - defaults to TENNIS for every existing call site. */
  sport?: "TENNIS" | "PADEL";
  /** The page's language (docs/I18N.md). */
  locale?: Locale;
}) {
  if (standings.mode === "individual") {
    return (
      <div className="flex flex-col gap-8">
        <TournamentStandings
          rows={standings.rows}
          showWinner={showWinner}
          roundRobinDone={standings.roundRobinDone}
          hasPlayoffFinal={hasPlayoffFinal}
          emptyMessage={emptyMessage}
          locale={locale}
        />
        {standings.placedTable && (
          <div className="flex flex-col gap-2">
            <PlacedTableHeading
              tournamentId={tournamentId}
              tournamentName={tournamentName}
              rows={standings.placedTable.rows}
              complete={standings.placedTable.complete}
              sport={sport}
              locale={locale}
            />
            <PlacedTournamentStandings
              rows={standings.placedTable.rows}
              complete={standings.placedTable.complete}
              locale={locale}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {standings.groupings.map((grouping, groupingIndex) => (
        <div key={grouping.title ?? groupingIndex} className="flex flex-col gap-6">
          {grouping.title && <h2 className="text-base font-semibold">{translateLabel(grouping.title, locale)}</h2>}
          {grouping.groups.map((group) => {
            const seedStyle = SEED_GROUP_STYLE[group.label];
            return (
              <div key={group.label} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className={cn(
                      "flex items-center gap-1.5 text-sm font-semibold",
                      seedStyle?.text ?? "text-muted-foreground",
                    )}
                  >
                    {seedStyle && <span className={cn("size-2 rounded-full", seedStyle.dot)} />}
                    {translateLabel(group.label, locale)}
                  </h3>
                  {renderGroupHeaderExtra?.(group)}
                </div>
                <TournamentStandings
                  rows={group.rows}
                  showWinner={showWinner && !grouping.disableGroupWinner}
                  roundRobinDone={group.roundRobinDone}
                  hasPlayoffFinal={hasPlayoffFinal}
                  emptyMessage={locale === "en" ? "No matches yet." : "Матчів ще немає."}
                  locale={locale}
                />
              </div>
            );
          })}
        </div>
      ))}
      {standings.placedTable && (
        <div className="flex flex-col gap-2">
          <PlacedTableHeading
            tournamentId={tournamentId}
            tournamentName={tournamentName}
            rows={standings.placedTable.rows}
            complete={standings.placedTable.complete}
            locale={locale}
          />
          <PlacedTournamentStandings
            rows={standings.placedTable.rows}
            complete={standings.placedTable.complete}
            locale={locale}
          />
        </div>
      )}
    </div>
  );
}
