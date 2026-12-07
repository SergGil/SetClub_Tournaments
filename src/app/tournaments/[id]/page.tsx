import { PencilIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PhotoUploadDialog } from "@/components/admin/photo-upload-dialog";
import { FormatRulesButton } from "@/components/format-rules-info";
import { MatchSummary } from "@/components/match-summary";
import { ScrollToTopOnMount } from "@/components/scroll-to-top-on-mount";
import { TournamentGallery } from "@/components/tournament-gallery";
import { TournamentPlayoffs } from "@/components/tournament-playoffs";
import { TournamentStandingsSection } from "@/components/tournament-standings";
import { TournamentTiesSection } from "@/components/tournament-ties-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateUTC } from "@/lib/date-format";
import { hasFinalMatch, isPlayoffRound } from "@/lib/playoff-rounds";
import { isDomainAdmin } from "@/lib/permissions";
import { countLabel, MATCH_FORMS, PARTICIPANT_FORMS } from "@/lib/pluralize";
import { getTournamentMatches } from "@/lib/queries/matches";
import { getTournamentById } from "@/lib/queries/tournaments";
import { buildMatchPreview } from "@/lib/rating/match-preview";
import {
  getDoublesRatings,
  getDoublesSetClubPoints,
  getSinglesRatings,
  getSinglesSetClubPoints,
  ROLLING_SEASON,
} from "@/lib/rating/ratings-data";
import { shareCardPath } from "@/lib/share/card-path";
import { getTournamentStandingsRows } from "@/lib/tournament-standings";
import { getTeamTieStandings } from "@/lib/tournament-ties";
import {
  COURT_SURFACE_LABEL,
  COURT_SURFACE_VARIANT,
  TOURNAMENT_FORMAT_LABEL,
  TOURNAMENT_STATUS_LABEL,
  TOURNAMENT_STATUS_VARIANT,
} from "@/lib/validation/tournament";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const tournament = await getTournamentById(id);
  if (!tournament) return { title: "Турнір" };

  // Same card the "Поділитися" button on this page generates (see
  // TournamentStandingsSection) - reused here so a plain link to this page
  // (pasted into a chat without going through that button) still gets a
  // real standings-card preview instead of the site-wide default. 404s
  // itself (no image shown, not a broken page) until the tournament has at
  // least one decided placement - see /api/share/tournament/[id]/route.tsx.
  const description = tournament.description || `Результати та турнірна таблиця — ${tournament.name}`;
  const image = shareCardPath({ kind: "tournament", id });
  return {
    title: tournament.name,
    description,
    alternates: { canonical: `/tournaments/${id}` },
    openGraph: {
      title: tournament.name,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: tournament.name }],
    },
    twitter: { card: "summary_large_image", title: tournament.name, description, images: [image] },
  };
}

export default async function TournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tournament = await getTournamentById(id);
  if (!tournament) notFound();

  // A women-only tournament's own participants may only ever have a rating
  // in the women's pool (see docs/RATING.md) - querying the general pool here
  // regardless would silently show them as unrated on their own tournament's
  // page.
  const ratingScope = tournament.isWomensOnly ? "women" : "general";
  const [
    matches,
    standings,
    isAdmin,
    singlesRatings,
    doublesRatings,
    singlesSetClubPoints,
    doublesSetClubPoints,
    teamTieStandings,
  ] = await Promise.all([
    getTournamentMatches(id),
    getTournamentStandingsRows(id, tournament.format, tournament.participants),
    isDomainAdmin("TENNIS"),
    getSinglesRatings(ratingScope),
    getDoublesRatings(ratingScope),
    getSinglesSetClubPoints(ROLLING_SEASON, ratingScope),
    getDoublesSetClubPoints(ROLLING_SEASON, ratingScope),
    tournament.format === "MIXED" ? getTeamTieStandings(id) : Promise.resolve(null),
  ]);
  const tournamentHasFinal = hasFinalMatch(matches);
  // Playoff matches (Фінал/За 3 місце/etc) already get their own read-only
  // summary in TournamentPlayoffs above, and a tie's rubbers get their own
  // card in TournamentTiesSection below - listing either again in the flat
  // list here would just be a duplicate, since this page has no editing UI
  // either way (unlike the admin "Матчі" tab, which is the actual
  // management surface and intentionally still shows every match).
  const groupStageMatches = matches.filter((match) => !isPlayoffRound(match.round) && match.tieId == null);
  const singlesRatingById = new Map(singlesRatings.map((r) => [r.playerId, r.rating]));
  const doublesRatingById = new Map(doublesRatings.map((r) => [r.playerId, r.rating]));
  const singlesPointsById = new Map(singlesSetClubPoints.map((r) => [r.playerId, r.points]));
  const doublesPointsById = new Map(doublesSetClubPoints.map((r) => [r.playerId, r.points]));
  const singlesRankById = Object.fromEntries(singlesSetClubPoints.map((r, i) => [r.playerId, i + 1]));
  const doublesRankById = Object.fromEntries(doublesSetClubPoints.map((r, i) => [r.playerId, i + 1]));

  return (
    <div className="flex flex-col gap-8">
      <ScrollToTopOnMount resetKey={id} />
      <Link href="/tournaments" className="text-sm text-foreground/80 hover:text-foreground">
        ← Усі турніри
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
              {tournament.name}
            </h1>
            {tournament.isWomensOnly && <Badge variant="accent">Жіночий</Badge>}
            <Badge variant={TOURNAMENT_STATUS_VARIANT[tournament.status]}>
              {TOURNAMENT_STATUS_LABEL[tournament.status]}
            </Badge>
            <Badge variant={COURT_SURFACE_VARIANT[tournament.surface]}>
              {COURT_SURFACE_LABEL[tournament.surface]}
            </Badge>
            {standings.formatRulesKind && (
              <FormatRulesButton kind={standings.formatRulesKind} format={tournament.format} />
            )}
          </div>
          <p className="mt-1 text-sm text-foreground/80">
            {TOURNAMENT_FORMAT_LABEL[tournament.format]} · {formatDateUTC(new Date(tournament.startDate))} –{" "}
            {formatDateUTC(new Date(tournament.endDate))}
          </p>
          {tournament.description && <p className="mt-3 max-w-xl text-sm">{tournament.description}</p>}
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <PhotoUploadDialog tournamentId={tournament.id} />
            <Button variant="outline" render={<Link href={`/admin/tournaments/${tournament.id}`} />}>
              <PencilIcon /> Керувати
            </Button>
          </div>
        )}
      </div>

      {/* A team tournament's own team-vs-team standings are the primary
          result (see docs/TOURNAMENT_TEAMS.md) - shown ahead of the
          per-team individual breakdown below, not after it. */}
      {teamTieStandings && (
        <TournamentTiesSection
          tournamentId={tournament.id}
          ties={teamTieStandings.ties}
          standingsRows={teamTieStandings.rows}
          roundRobinDone={teamTieStandings.roundRobinDone}
        />
      )}

      <div>
        <h2 className="mb-3 text-lg font-semibold">
          {countLabel(tournament.participants.length, PARTICIPANT_FORMS)}
        </h2>
        <TournamentStandingsSection
          standings={standings}
          showWinner={tournament.status === "COMPLETED"}
          hasPlayoffFinal={tournamentHasFinal}
          tournamentId={tournament.id}
          tournamentName={tournament.name}
          emptyMessage={
            tournament.format === "DOUBLES" ? "Пар ще не сформовано." : "Учасників ще не додано."
          }
        />
      </div>

      <TournamentPlayoffs
        matches={matches}
        singlesRankById={singlesRankById}
        doublesRankById={doublesRankById}
      />

      <div>
        <h2 className="mb-3 text-lg font-semibold">{countLabel(groupStageMatches.length, MATCH_FORMS)}</h2>
        <div className="flex flex-col gap-2">
          {groupStageMatches.map((match) => (
            <MatchSummary
              key={match.id}
              match={match}
              showTournament={false}
              preview={
                match.status === "SCHEDULED"
                  ? buildMatchPreview(
                      match,
                      singlesRatingById,
                      doublesRatingById,
                      singlesPointsById,
                      doublesPointsById,
                    )
                  : undefined
              }
              singlesRankById={singlesRankById}
              doublesRankById={doublesRankById}
            />
          ))}
          {groupStageMatches.length === 0 && (
            <p className="text-sm text-foreground/80">Матчів ще не заплановано.</p>
          )}
        </div>
      </div>

      <TournamentGallery tournamentId={tournament.id} canManage={isAdmin} />
    </div>
  );
}
