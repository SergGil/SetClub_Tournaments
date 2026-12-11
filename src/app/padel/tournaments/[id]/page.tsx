import { PencilIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "@/components/localized-link";
import { notFound } from "next/navigation";

import { PadelPhotoUploadDialog } from "@/components/admin/padel-photo-upload-dialog";
import { FormatRulesButton } from "@/components/format-rules-info";
import { MatchSummary } from "@/components/match-summary";
import { PadelTournamentGallery } from "@/components/padel-tournament-gallery";
import { ScrollToTopOnMount } from "@/components/scroll-to-top-on-mount";
import { TournamentPlayoffs } from "@/components/tournament-playoffs";
import { TournamentStandingsSection } from "@/components/tournament-standings";
import { TournamentTiesSection } from "@/components/tournament-ties-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateUTC } from "@/lib/date-format";
import { localizedOptionalText, tournamentName } from "@/lib/i18n/content";
import { ogLocale } from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { getPadelTeamTieStandings } from "@/lib/padel-tournament-ties";
import { getPadelTournamentStandingsRows } from "@/lib/padel-tournament-standings";
import { isDomainAdmin } from "@/lib/permissions";
import { countLabel, MATCH_FORMS, PARTICIPANT_FORMS } from "@/lib/pluralize";
import { getPadelTournamentMatches } from "@/lib/queries/padel-matches";
import { getPadelTournamentById } from "@/lib/queries/padel-tournaments";
import { hasFinalMatch, isPlayoffRound } from "@/lib/playoff-rounds";
import { buildMatchPreview } from "@/lib/rating/match-preview";
import {
  getPadelDoublesRatings,
  getPadelDoublesSetClubPoints,
  getPadelSinglesRatings,
  getPadelSinglesSetClubPoints,
  PADEL_ROLLING_SEASON,
} from "@/lib/rating/padel-ratings-data";
import { shareCardPath } from "@/lib/share/card-path";
import {
  TOURNAMENT_STATUS_VARIANT,
  tournamentFormatLabel,
  tournamentStatusLabel,
} from "@/lib/validation/tournament";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const [tournament, { locale, t }] = await Promise.all([getPadelTournamentById(id), getTranslator()]);
  if (!tournament) return { title: t("Турнір (Падел)", "Tournament (Padel)") };

  // Padel twin of tournaments/[id]/page.tsx's generateMetadata - see its
  // comment for the full rationale.
  const name = tournamentName(tournament, locale);
  const description =
    localizedOptionalText(tournament.description, tournament.descriptionEn, locale) ||
    t(`Результати та турнірна таблиця (Падел) — ${name}`, `Results and standings (Padel) — ${name}`);
  const image = shareCardPath({ kind: "padel-tournament", id });
  return {
    title: name,
    description,
    alternates: localeAlternates(`/padel/tournaments/${id}`, locale),
    openGraph: {
      locale: ogLocale(locale),
      title: name,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: name }],
    },
    twitter: {
      card: "summary_large_image",
      title: name,
      description,
      images: [image],
    },
  };
}

export default async function PadelTournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tournament = await getPadelTournamentById(id);
  if (!tournament) notFound();
  const { locale, t } = await getTranslator();
  const name = tournamentName(tournament, locale);
  const description = localizedOptionalText(tournament.description, tournament.descriptionEn, locale);

  // A women-only tournament's own participants may only ever have a rating in the
  // women's pool (see docs/RATING.md) - querying the general pool here regardless
  // would silently show them as unrated on their own tournament's page.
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
    getPadelTournamentMatches(id),
    getPadelTournamentStandingsRows(id, tournament.format, tournament.participants),
    isDomainAdmin("PADEL"),
    getPadelSinglesRatings(ratingScope),
    getPadelDoublesRatings(ratingScope),
    getPadelSinglesSetClubPoints(PADEL_ROLLING_SEASON, ratingScope),
    getPadelDoublesSetClubPoints(PADEL_ROLLING_SEASON, ratingScope),
    tournament.format === "MIXED" ? getPadelTeamTieStandings(id) : Promise.resolve(null),
  ]);
  const tournamentHasFinal = hasFinalMatch(matches);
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
      <Link href="/padel/tournaments" className="text-sm text-foreground/80 hover:text-foreground">
        {t("← Усі турніри", "← All tournaments")}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
              {name}
            </h1>
            {tournament.isWomensOnly && <Badge variant="accent">{t("Жіночий", "Women's")}</Badge>}
            <Badge variant={TOURNAMENT_STATUS_VARIANT[tournament.status]}>
              {tournamentStatusLabel(tournament.status, locale)}
            </Badge>
            {standings.formatRulesKind && (
              <FormatRulesButton kind={standings.formatRulesKind} format={tournament.format} />
            )}
          </div>
          <p className="mt-1 text-sm text-foreground/80">
            {tournamentFormatLabel(tournament.format, locale)} · {formatDateUTC(new Date(tournament.startDate))} –{" "}
            {formatDateUTC(new Date(tournament.endDate))}
          </p>
          {description && <p className="mt-3 max-w-xl text-sm">{description}</p>}
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <PadelPhotoUploadDialog tournamentId={tournament.id} />
            <Button variant="outline" render={<Link href={`/admin/padel/tournaments/${tournament.id}`} />}>
              <PencilIcon /> {t("Керувати", "Manage")}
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
          locale={locale}
          sport="PADEL"
        />
      )}

      <div>
        <h2 className="mb-3 text-lg font-semibold">
          {countLabel(tournament.participants.length, PARTICIPANT_FORMS, locale)}
        </h2>
        <TournamentStandingsSection
          standings={standings}
          showWinner={tournament.status === "COMPLETED"}
          hasPlayoffFinal={tournamentHasFinal}
          tournamentId={tournament.id}
          tournamentName={name}
          locale={locale}
          emptyMessage={
            tournament.format === "DOUBLES"
              ? t("Пар ще не сформовано.", "No pairs formed yet.")
              : t("Учасників ще не додано.", "No participants added yet.")
          }
          sport="PADEL"
        />
      </div>

      <TournamentPlayoffs
        matches={matches}
        locale={locale}
        singlesRankById={singlesRankById}
        doublesRankById={doublesRankById}
        sport="PADEL"
      />

      <div>
        <h2 className="mb-3 text-lg font-semibold">{countLabel(groupStageMatches.length, MATCH_FORMS, locale)}</h2>
        <div className="flex flex-col gap-2">
          {groupStageMatches.map((match) => (
            <MatchSummary
              key={match.id}
              match={match}
              showTournament={false}
              locale={locale}
              sport="PADEL"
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
            <p className="text-sm text-foreground/80">{t("Матчів ще не заплановано.", "No matches scheduled yet.")}</p>
          )}
        </div>
      </div>

      <PadelTournamentGallery tournamentId={tournament.id} canManage={isAdmin} locale={locale} />
    </div>
  );
}
