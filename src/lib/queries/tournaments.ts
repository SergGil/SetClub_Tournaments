import { cache } from "react";

import { prisma } from "@/lib/db";
import type { TournamentFormat } from "@/lib/validation/tournament";

export function getTournaments() {
  return prisma.tournament.findMany({
    orderBy: { startDate: "desc" },
    include: { _count: { select: { participants: true, matches: true } } },
  });
}

export type TournamentListItem = Awaited<ReturnType<typeof getTournaments>>[number];

/** Completed tournaments whose startDate falls in the given calendar year - for the "Рік у SET.club" share card (src/lib/share/season-card-data.ts). */
export function getSeasonTournamentCount(year: number): Promise<number> {
  const start = new Date(`${year}-01-01T00:00:00.000Z`);
  const end = new Date(`${year + 1}-01-01T00:00:00.000Z`);
  return prisma.tournament.count({ where: { status: "COMPLETED", startDate: { gte: start, lt: end } } });
}

/**
 * Every women-only tournament's id, club-wide - lets a page that renders a
 * mix of matches from different tournaments (e.g. /matches, a player's own
 * match history) pick the correct rating pool per match (see docs/RATING.md)
 * via `womensOnlyTournamentIds.has(match.tournament.id)`, without adding
 * `isWomensOnly` to the shared `matchWithDetailsInclude` select - that field
 * would ripple into every MatchWithDetails consumer, including Padel's
 * structurally-typed matches (which have no such column at all).
 */
export async function getWomensOnlyTournamentIds(): Promise<Set<string>> {
  const rows = await prisma.tournament.findMany({ where: { isWomensOnly: true }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

export type TournamentSortKey = "startDate" | "participants" | "matches";
export type TournamentSort = { key: TournamentSortKey; dir: "asc" | "desc" };

/**
 * The first `limit` tournaments (newest first by default, optionally
 * name-matching `query`, filtered to a single `format`, and/or sorted by a
 * different column) plus the total count, for a "load more" + search + sort
 * list.
 */
export async function getTournamentsPage(
  limit: number,
  query?: string,
  sort?: TournamentSort,
  format?: TournamentFormat,
): Promise<{ tournaments: TournamentListItem[]; total: number }> {
  const where = {
    // nameEn too, so a search typed on the English version finds an
    // English-named tournament (docs/I18N.md).
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { nameEn: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(format ? { format } : {}),
  };
  const dir = sort?.dir ?? "desc";
  const orderBy =
    sort?.key === "participants"
      ? { participants: { _count: dir } }
      : sort?.key === "matches"
        ? { matches: { _count: dir } }
        : { startDate: dir };
  const [tournaments, total] = await Promise.all([
    prisma.tournament.findMany({
      where,
      orderBy,
      include: { _count: { select: { participants: true, matches: true } } },
      take: limit,
    }),
    prisma.tournament.count({ where }),
  ]);
  return { tournaments, total };
}

// Wrapped in React's cache() so generateMetadata() and the page component -
// both of which call this with the same id on the same request - share one
// query instead of hitting the DB twice (Next.js's documented pattern for
// this; see node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md).
export const getTournamentById = cache((id: string) => {
  return prisma.tournament.findUnique({
    where: { id },
    include: {
      participants: {
        include: { player: { select: { id: true, name: true, nickname: true } } },
        orderBy: { joinedAt: "asc" },
      },
      // Extra round-robin groups the admin named via "Додати групу", on top
      // of the built-in 1-6 (A-F) range (see createTournamentGroupAction).
      // members included so the admin edit dialog (EditTournamentGroupDialog)
      // can pre-select the group's current roster.
      groups: {
        orderBy: { number: "asc" },
        include: { members: { select: { playerId: true } } },
      },
      _count: { select: { matches: true } },
    },
  });
});

export type TournamentWithRoster = NonNullable<Awaited<ReturnType<typeof getTournamentById>>>;

export function getAllTournamentParticipants() {
  return prisma.tournamentParticipant.findMany({
    include: {
      tournament: { select: { name: true, startDate: true } },
      // nickname included so the CSV export can go through displayName()
      // like the rest of the app, instead of the raw (possibly ambiguous
      // between two same-named players) `name`.
      player: { select: { name: true, nickname: true } },
    },
    orderBy: [{ tournament: { startDate: "desc" } }, { joinedAt: "asc" }],
  });
}
