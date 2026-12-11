import type { Metadata } from "next";

import Link from "@/components/localized-link";

import { PageHeroGlow } from "@/components/page-hero-glow";
import { PillFilterGroup, PillFilterLink } from "@/components/pill-filter";
import { RankTrendArrow } from "@/components/rank-trend-arrow";
import { RatingDistributionChart } from "@/components/rating-distribution-chart";
import { RatingSparkline } from "@/components/rating-sparkline";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from "@/components/ui/table";
import { pick } from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { getSession } from "@/lib/permissions";
import { displayName } from "@/lib/player-display";
import { getPlayerByUserId, getPlayers } from "@/lib/queries/players";
import { RANK_STYLE } from "@/lib/rank-style";
import type { DistributionPoint } from "@/lib/rating-distribution";
import { ratingInformerSections, setClubInformerSections } from "@/lib/rating-informers";
import { conservativeRating } from "@/lib/rating/glicko2";
import { conservativeOrdinal, displaySpread } from "@/lib/rating/openskill";
import { PROVISIONAL_MATCH_THRESHOLD } from "@/lib/rating/ratings-data";
import type { GenderFilter, RatingScope } from "@/lib/rating/ratings-data";
import {
  getAllPadelRatingHistories,
  getPadelDoublesRatings,
  getPadelDoublesRatingsTrend,
  getPadelDoublesSetClubPoints,
  getPadelDoublesSetClubTrend,
  getPadelSetClubSeasons,
  getPadelSinglesRatings,
  getPadelSinglesRatingsTrend,
  getPadelSinglesSetClubPoints,
  getPadelSinglesSetClubTrend,
  PADEL_ROLLING_SEASON,
} from "@/lib/rating/padel-ratings-data";
import type { PadelSetClubSeason } from "@/lib/rating/padel-ratings-data";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Рейтинг (Падел)", "Rating (Padel)"), alternates: localeAlternates("/padel/rating", locale) };
}

const FORMAT_FILTERS = [
  { value: "singles", label: { uk: "Одиночні", en: "Singles" } },
  { value: "doubles", label: { uk: "Парні", en: "Doubles" } },
] as const;

const MODEL_FILTERS = [
  { value: "setclub", singlesLabel: "SET.club", doublesLabel: "SET.club" },
  { value: "official", singlesLabel: "Glicko-2", doublesLabel: "OpenSkill" },
] as const;

/**
 * "general" excludes women-only padel tournaments (PadelTournament.isWomensOnly) from
 * their matches entirely - see docs/RATING.md's women's-pool section. Labeled "Усі"/"Жіночий"
 * (not "Загальний") for the same reason as /rating: "Загальний" is the SET.club period pill.
 */
const POOL_FILTERS = [
  { value: "general", label: { uk: "Усі", en: "All" } },
  { value: "women", label: { uk: "Жіночий", en: "Women's" } },
] as const;

/** Only offered for the "general" pool, same as /rating - see GenderFilter. */
const GENDER_FILTERS = [
  { value: "all", label: { uk: "Усі", en: "All" } },
  { value: "male", label: { uk: "Чоловіки", en: "Men" } },
  { value: "female", label: { uk: "Жінки", en: "Women" } },
] as const;

function buildHref(next: { format: string; model: string; pool: string; gender: string }) {
  const params = new URLSearchParams();
  if (next.format !== "singles") params.set("format", next.format);
  if (next.model !== "setclub") params.set("model", next.model);
  // "general" is the default pool - omitted from the URL like the other defaults.
  if (next.pool !== "general") params.set("pool", next.pool);
  // Only meaningful for the general pool - dropped when switching to the women's pool.
  if (next.pool === "general" && next.gender !== "all") params.set("gender", next.gender);
  const qs = params.toString();
  return qs ? `?${qs}` : "?";
}

function buildSeasonHref(format: string, model: string, pool: string, gender: string, season: PadelSetClubSeason): string {
  const params = new URLSearchParams();
  if (format !== "singles") params.set("format", format);
  if (model !== "setclub") params.set("model", model);
  if (pool !== "general") params.set("pool", pool);
  if (pool === "general" && gender !== "all") params.set("gender", gender);
  params.set("season", String(season));
  return `?${params.toString()}`;
}

export default async function PadelRatingPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string; model?: string; pool?: string; gender?: string; season?: string }>;
}) {
  const { format, model, pool, gender, season } = await searchParams;
  const { locale, t } = await getTranslator();
  const activeFormat = format === "doubles" ? "doubles" : "singles";
  // "general" excludes women-only tournaments entirely (see RatingScope) - the women's pool only shows when explicitly requested.
  const activeScope: RatingScope = pool === "women" ? "women" : "general";
  const activeGender: GenderFilter =
    activeScope === "general" && (gender === "male" || gender === "female") ? gender : "all";
  const activeModel = model === "official" ? "official" : "setclub";
  const showSetClubDoubles = activeFormat === "doubles" && activeModel === "setclub";
  const showSetClubSingles = activeFormat === "singles" && activeModel === "setclub";

  const [players, singlesRatings, doublesRatings, session, setClubSeasons, singlesRatingsTrend, doublesRatingsTrend, ratingHistories] =
    await Promise.all([
      getPlayers(),
      getPadelSinglesRatings(activeScope, activeGender),
      getPadelDoublesRatings(activeScope, activeGender),
      getSession(),
      getPadelSetClubSeasons(activeFormat === "doubles" ? "DOUBLES" : "SINGLES", activeScope),
      getPadelSinglesRatingsTrend(activeScope, activeGender),
      getPadelDoublesRatingsTrend(activeScope, activeGender),
      getAllPadelRatingHistories(activeFormat === "doubles" ? "DOUBLES" : "SINGLES", activeScope),
    ]);
  const officialTrend = activeFormat === "singles" ? singlesRatingsTrend : doublesRatingsTrend;
  const viewerPlayer = session?.user ? await getPlayerByUserId(session.user.id) : null;
  const nameById = new Map(
    players.map((p) => [p.id, { name: displayName(p), image: p.user?.image ?? null }]),
  );

  const parsedSeason = season && season !== PADEL_ROLLING_SEASON ? Number(season) : undefined;
  const activeSeason: PadelSetClubSeason =
    season === PADEL_ROLLING_SEASON
      ? PADEL_ROLLING_SEASON
      : parsedSeason && setClubSeasons.includes(parsedSeason)
        ? parsedSeason
        : PADEL_ROLLING_SEASON;
  const setClubPoints = showSetClubDoubles
    ? await getPadelDoublesSetClubPoints(activeSeason, activeScope, activeGender)
    : showSetClubSingles
      ? await getPadelSinglesSetClubPoints(activeSeason, activeScope, activeGender)
      : [];
  const setClubTrend = showSetClubDoubles
    ? await getPadelDoublesSetClubTrend(activeSeason, activeScope, activeGender)
    : showSetClubSingles
      ? await getPadelSinglesSetClubTrend(activeSeason, activeScope, activeGender)
      : new Map<string, number>();

  const rows =
    activeFormat === "singles"
      ? singlesRatings.map((row) => ({
          playerId: row.playerId,
          rating: Math.round(conservativeRating(row.rating)),
          spread: Math.round(row.rating.rd),
          matchesPlayed: row.matchesPlayed,
        }))
      : doublesRatings.map((row) => ({
          playerId: row.playerId,
          rating: Math.round(conservativeOrdinal(row.rating)),
          spread: Math.round(displaySpread(row.rating.sigma)),
          matchesPlayed: row.matchesPlayed,
        }));

  const rankedRows = rows.filter((row) => row.matchesPlayed >= PROVISIONAL_MATCH_THRESHOLD);
  const provisionalRows = rows.filter((row) => row.matchesPlayed < PROVISIONAL_MATCH_THRESHOLD);

  // Not while a gender filter is on - then the filter itself is why the viewer can be missing.
  const viewerMissingFromTable =
    activeGender === "all" && Boolean(viewerPlayer) && !rows.some((row) => row.playerId === viewerPlayer!.id);

  // Only ranked (non-provisional) players - mixing in <10-match players would
  // reintroduce the same "wild outlier from a tiny sample" skew the table
  // segmentation below was built to hide (see docs/CHANGELOG.md 2026-08-04).
  const distributionPoints: DistributionPoint[] = rankedRows
    .map((row) => {
      const player = nameById.get(row.playerId);
      return player ? { playerId: row.playerId, name: player.name, value: row.rating } : null;
    })
    .filter((p): p is DistributionPoint => p !== null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow variant="padel" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            {t("Рейтинг (Падел)", "Rating (Padel)")}
          </h1>
          <p className="text-sm text-foreground/80">
            {t(
              "Індивідуальний рейтинг гравців клубу з урахуванням сили суперників і рахунку геймів.",
              "An individual rating of club players that weighs opponents' strength and the game score.",
            )}
          </p>
        </div>
        <Link href="/padel/rating/compare" className="text-sm font-medium text-primary hover:underline">
          {t("Порівняти двох гравців →", "Compare two players →")}
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <PillFilterGroup>
          {FORMAT_FILTERS.map((filter) => (
            <PillFilterLink
              key={filter.value}
              href={buildHref({ format: filter.value, model: activeModel, pool: activeScope, gender: activeGender })}
              active={filter.value === activeFormat}
            >
              {pick(filter.label, locale)}
            </PillFilterLink>
          ))}
        </PillFilterGroup>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("Метод:", "Method:")}</span>
          <PillFilterGroup>
            {MODEL_FILTERS.map((filter) => (
              <PillFilterLink
                key={filter.value}
                href={buildHref({ format: activeFormat, model: filter.value, pool: activeScope, gender: activeGender })}
                active={filter.value === activeModel}
              >
                {activeFormat === "singles" ? filter.singlesLabel : filter.doublesLabel}
              </PillFilterLink>
            ))}
          </PillFilterGroup>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("Категорія:", "Category:")}</span>
          <PillFilterGroup>
            {POOL_FILTERS.map((filter) => (
              <PillFilterLink
                key={filter.value}
                href={buildHref({ format: activeFormat, model: activeModel, pool: filter.value, gender: activeGender })}
                active={filter.value === activeScope}
              >
                {pick(filter.label, locale)}
              </PillFilterLink>
            ))}
          </PillFilterGroup>
        </div>
        {activeScope === "general" && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{t("Стать:", "Gender:")}</span>
            <PillFilterGroup>
              {GENDER_FILTERS.map((filter) => (
                <PillFilterLink
                  key={filter.value}
                  href={buildHref({ format: activeFormat, model: activeModel, pool: activeScope, gender: filter.value })}
                  active={filter.value === activeGender}
                >
                  {pick(filter.label, locale)}
                </PillFilterLink>
              ))}
            </PillFilterGroup>
          </div>
        )}
      </div>

      {(showSetClubDoubles || showSetClubSingles) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillFilterGroup>
            <PillFilterLink
              href={buildSeasonHref(activeFormat, activeModel, activeScope, activeGender, PADEL_ROLLING_SEASON)}
              active={activeSeason === PADEL_ROLLING_SEASON}
            >
              {t("Загальний", "Overall")}
            </PillFilterLink>
            {setClubSeasons.map((y) => (
              <PillFilterLink
                key={y}
                href={buildSeasonHref(activeFormat, activeModel, activeScope, activeGender, y)}
                active={activeSeason === y}
                className="tabular-nums"
              >
                {y}
              </PillFilterLink>
            ))}
          </PillFilterGroup>
        </div>
      )}

      {showSetClubDoubles || showSetClubSingles ? (
        <>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead className="sticky left-0 z-10 bg-card">{t("Гравець", "Player")}</TableHead>
                  <TableHead className="text-right">{t("Бали", "Points")}</TableHead>
                  <TableHead className="text-right">{t("Турнірів", "Tournaments")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {setClubPoints.map((row, index) => {
                  const player = nameById.get(row.playerId);
                  if (!player) return null;
                  return (
                    <TableRow
                      key={row.playerId}
                      className={cn("group", row.playerId === viewerPlayer?.id && "bg-accent/50")}
                    >
                      <TableCell>
                        <span className="flex items-center">
                          <span
                            className={cn(
                              "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                              RANK_STYLE[index] ?? "text-muted-foreground",
                            )}
                          >
                            {index + 1}
                          </span>
                          <RankTrendArrow delta={setClubTrend.get(row.playerId)} />
                        </span>
                      </TableCell>
                      <TableRowHeader
                        className={cn(
                          "sticky left-0 z-10 font-medium whitespace-nowrap group-hover:bg-muted/50",
                          row.playerId === viewerPlayer?.id
                            ? "bg-[color-mix(in_oklch,var(--accent)_50%,var(--card))]"
                            : "bg-card",
                        )}
                      >
                        <Link
                          href={`/padel/players/${row.playerId}`}
                          className="flex items-center gap-2 hover:underline"
                        >
                          <Avatar className="size-6">
                            <AvatarImage src={player.image ?? undefined} alt={player.name} />
                            <AvatarFallback className="text-[10px]">
                              {player.name.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {player.name}
                        </Link>
                      </TableRowHeader>
                      <TableCell className="text-right tabular-nums">{row.points}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {row.tournamentsPlayed}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {setClubPoints.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      {activeGender !== "all"
                        ? t(
                            "Серед гравців обраної статі ще немає балів у цьому сезоні.",
                            "No players of the selected gender have points this season yet.",
                          )
                        : showSetClubDoubles
                          ? t(
                              "Ще немає завершених парних турнірів у цьому сезоні.",
                              "No completed doubles tournaments this season yet.",
                            )
                          : t(
                              "Ще немає завершених одиночних турнірів у цьому сезоні.",
                              "No completed singles tournaments this season yet.",
                            )}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t("Як рахуються бали SET.club", "How SET.club points are calculated")}</p>
            {setClubInformerSections(activeFormat, locale, { withPoolSection: false }).map((section) => (
              <details key={section.id} className="rounded-lg border bg-card p-4">
                <summary className="cursor-pointer font-medium">{section.title}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{section.body}</p>
              </details>
            ))}
          </div>
        </>
      ) : (
        <>
          <RatingDistributionChart
            title={t(
              `Розподіл рейтингу — ${activeFormat === "singles" ? "одиночний" : "парний"}`,
              `Rating distribution — ${activeFormat === "singles" ? "singles" : "doubles"}`,
            )}
            points={distributionPoints}
          />

          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead className="sticky left-0 z-10 bg-card">{t("Гравець", "Player")}</TableHead>
                  <TableHead className="text-right">{t("Рейтинг", "Rating")}</TableHead>
                  <TableHead className="text-right">{t("Тренд", "Trend")}</TableHead>
                  <TableHead className="text-right">{t("Матчів", "Matches")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rankedRows.map((row, index) => {
                  const player = nameById.get(row.playerId);
                  if (!player) return null;
                  return (
                    <TableRow
                      key={row.playerId}
                      className={cn("group", row.playerId === viewerPlayer?.id && "bg-accent/50")}
                    >
                      <TableCell>
                        <span className="flex items-center">
                          <span
                            className={cn(
                              "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                              RANK_STYLE[index] ?? "text-muted-foreground",
                            )}
                          >
                            {index + 1}
                          </span>
                          <RankTrendArrow delta={officialTrend.get(row.playerId)} />
                        </span>
                      </TableCell>
                      <TableRowHeader
                        className={cn(
                          "sticky left-0 z-10 font-medium whitespace-nowrap group-hover:bg-muted/50",
                          row.playerId === viewerPlayer?.id
                            ? "bg-[color-mix(in_oklch,var(--accent)_50%,var(--card))]"
                            : "bg-card",
                        )}
                      >
                        <Link
                          href={`/padel/players/${row.playerId}`}
                          className="flex items-center gap-2 hover:underline"
                        >
                          <Avatar className="size-6">
                            <AvatarImage src={player.image ?? undefined} alt={player.name} />
                            <AvatarFallback className="text-[10px]">
                              {player.name.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {player.name}
                        </Link>
                      </TableRowHeader>
                      <TableCell className="text-right tabular-nums">
                        {row.rating}
                        <span className="ml-1 text-xs text-muted-foreground">±{row.spread}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="inline-flex justify-end">
                          <RatingSparkline points={(ratingHistories[row.playerId] ?? []).slice(-6)} />
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {row.matchesPlayed}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {rankedRows.length === 0 && rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      {activeGender !== "all"
                        ? t(
                            "Серед гравців обраної статі ще немає завершених матчів цього формату.",
                            "No players of the selected gender have completed matches of this format yet.",
                          )
                        : t("Ще немає завершених матчів цього формату.", "No completed matches of this format yet.")}
                    </TableCell>
                  </TableRow>
                )}
                {rankedRows.length === 0 && rows.length > 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      {t(
                        `Ще ніхто не зіграв ${PROVISIONAL_MATCH_THRESHOLD}+ матчів цього формату — див. список нижче.`,
                        `No one has played ${PROVISIONAL_MATCH_THRESHOLD}+ matches of this format yet — see the list below.`,
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              {provisionalRows.length > 0 && (
                <TableBody>
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={5}
                      className="bg-muted/30 py-2 text-xs font-medium text-foreground"
                    >
                      {t(
                        `Менше ${PROVISIONAL_MATCH_THRESHOLD} матчів — рейтинг ще формується`,
                        `Fewer than ${PROVISIONAL_MATCH_THRESHOLD} matches — the rating is still settling`,
                      )}
                    </TableCell>
                  </TableRow>
                  {provisionalRows.map((row) => {
                    const player = nameById.get(row.playerId);
                    if (!player) return null;
                    return (
                      <TableRow
                        key={row.playerId}
                        className={cn("group", row.playerId === viewerPlayer?.id && "bg-accent/50")}
                      >
                        <TableCell>
                          <span className="flex size-6 items-center justify-center text-xs text-muted-foreground">
                            –
                          </span>
                        </TableCell>
                        <TableRowHeader
                          className={cn(
                            "sticky left-0 z-10 whitespace-nowrap text-muted-foreground group-hover:bg-muted/50",
                            row.playerId === viewerPlayer?.id
                              ? "bg-[color-mix(in_oklch,var(--accent)_50%,var(--card))]"
                              : "bg-card",
                          )}
                        >
                          <Link
                            href={`/padel/players/${row.playerId}`}
                            className="flex items-center gap-2 hover:underline"
                          >
                            <Avatar className="size-6">
                              <AvatarImage src={player.image ?? undefined} alt={player.name} />
                              <AvatarFallback className="text-[10px]">
                                {player.name.slice(0, 1).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            {player.name}
                          </Link>
                        </TableRowHeader>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {row.rating}
                          <span className="ml-1 text-xs">±{row.spread}</span>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="inline-flex justify-end">
                            <RatingSparkline points={(ratingHistories[row.playerId] ?? []).slice(-6)} />
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {row.matchesPlayed}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              )}
            </Table>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t("Як рахується рейтинг", "How the rating is calculated")}</p>
            {ratingInformerSections(locale, { withPoolSection: false }).map((section) => (
              <details
                key={section.id}
                open={section.id === "missing" && viewerMissingFromTable ? true : undefined}
                className="rounded-lg border bg-card p-4"
              >
                <summary className="cursor-pointer font-medium">{section.title}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{section.body}</p>
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
