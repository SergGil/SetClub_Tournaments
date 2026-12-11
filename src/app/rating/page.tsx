import type { Metadata } from "next";

import Link from "@/components/localized-link";

import { PageHeroGlow } from "@/components/page-hero-glow";
import { PillFilterGroup, PillFilterLink } from "@/components/pill-filter";
import { RankTrendArrow } from "@/components/rank-trend-arrow";
import { RatingDistributionChart } from "@/components/rating-distribution-chart";
import { RatingSparkline } from "@/components/rating-sparkline";
import { ShareResultButton } from "@/components/share-result-button";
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
import {
  getAllRatingHistories,
  getDoublesRatings,
  getDoublesRatingsTrend,
  getDoublesSetClubPoints,
  getDoublesSetClubTrend,
  getSetClubSeasons,
  getSinglesRatings,
  getSinglesRatingsTrend,
  getSinglesSetClubPoints,
  getSinglesSetClubTrend,
  PROVISIONAL_MATCH_THRESHOLD,
  ROLLING_SEASON,
} from "@/lib/rating/ratings-data";
import type { GenderFilter, RatingScope, SetClubSeason } from "@/lib/rating/ratings-data";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Рейтинг", "Rating"), alternates: localeAlternates("/rating", locale) };
}

const FORMAT_FILTERS = [
  { value: "singles", label: { uk: "Одиночні", en: "Singles" } },
  { value: "doubles", label: { uk: "Парні", en: "Doubles" } },
] as const;

/**
 * "general" excludes women-only tournaments (Tournament.isWomensOnly) from
 * their matches entirely - see docs/RATING.md's women's-pool section.
 * Labeled "Усі"/"Жіночий" rather than "Загальний"/"Жіночий" so it doesn't
 * read as a duplicate of the SET.club period pills below, which already use
 * "Загальний" for the rolling 52-week window.
 */
const POOL_FILTERS = [
  { value: "general", label: { uk: "Усі", en: "All" } },
  { value: "women", label: { uk: "Жіночий", en: "Women's" } },
] as const;

/** Only offered for the "general" pool - the women's pool already lists women only. Display-only: see GenderFilter. */
const GENDER_FILTERS = [
  { value: "all", label: { uk: "Усі", en: "All" } },
  { value: "male", label: { uk: "Чоловіки", en: "Men" } },
  { value: "female", label: { uk: "Жінки", en: "Women" } },
] as const;

/** "official" is Glicko-2 (singles) / OpenSkill (doubles); "setclub" is the club's own placement-points ladder (see src/lib/rating/setclub.ts and setclub-singles.ts) - the two are alternate calculation models for the same format, not separate pages. */
const MODEL_FILTERS = [
  { value: "setclub", singlesLabel: "SET.club", doublesLabel: "SET.club" },
  { value: "official", singlesLabel: "Glicko-2", doublesLabel: "OpenSkill" },
] as const;

function buildHref(next: { format: string; model: string; pool: string; gender: string }) {
  const params = new URLSearchParams();
  if (next.format !== "singles") params.set("format", next.format);
  // "setclub" is the default model (see activeModel below) - omitted from
  // the URL so the default view keeps a clean "?" / no query string.
  if (next.model !== "setclub") params.set("model", next.model);
  // "general" is the default pool - same omitted-when-default treatment.
  if (next.pool !== "general") params.set("pool", next.pool);
  // Only meaningful for the general pool - dropped when switching to the women's pool.
  if (next.pool === "general" && next.gender !== "all") params.set("gender", next.gender);
  const qs = params.toString();
  return qs ? `?${qs}` : "?";
}

/** Switching periods keeps the current format/model/pool/gender but always sets an explicit season - ROLLING_SEASON ("rolling") or a specific calendar year, see docs/RATING.md. */
function buildSeasonHref(format: string, model: string, pool: string, gender: string, season: SetClubSeason): string {
  const params = new URLSearchParams();
  if (format !== "singles") params.set("format", format);
  if (model !== "setclub") params.set("model", model);
  if (pool !== "general") params.set("pool", pool);
  if (pool === "general" && gender !== "all") params.set("gender", gender);
  params.set("season", String(season));
  return `?${params.toString()}`;
}

export default async function RatingPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string; model?: string; pool?: string; gender?: string; season?: string }>;
}) {
  const { format, model, pool, gender, season } = await searchParams;
  const { locale, t } = await getTranslator();
  const activeFormat = format === "doubles" ? "doubles" : "singles";
  // Set Club is the default landing view (see buildHref) - the official
  // Glicko-2/OpenSkill model only shows when explicitly requested.
  const activeModel = model === "official" ? "official" : "setclub";
  // "general" excludes women-only tournaments entirely (see RatingScope) -
  // the women's pool only shows when explicitly requested.
  const activeScope: RatingScope = pool === "women" ? "women" : "general";
  const activeGender: GenderFilter =
    activeScope === "general" && (gender === "male" || gender === "female") ? gender : "all";
  const showSetClubDoubles = activeFormat === "doubles" && activeModel === "setclub";
  const showSetClubSingles = activeFormat === "singles" && activeModel === "setclub";

  const [players, singlesRatings, doublesRatings, session, setClubSeasons, singlesRatingsTrend, doublesRatingsTrend, ratingHistories] =
    await Promise.all([
      getPlayers(),
      getSinglesRatings(activeScope, activeGender),
      getDoublesRatings(activeScope, activeGender),
      getSession(),
      getSetClubSeasons(activeFormat === "doubles" ? "DOUBLES" : "SINGLES", activeScope),
      getSinglesRatingsTrend(activeScope, activeGender),
      getDoublesRatingsTrend(activeScope, activeGender),
      getAllRatingHistories(activeFormat === "doubles" ? "DOUBLES" : "SINGLES", activeScope),
    ]);
  const officialTrend = activeFormat === "singles" ? singlesRatingsTrend : doublesRatingsTrend;
  const viewerPlayer = session?.user ? await getPlayerByUserId(session.user.id) : null;
  const nameById = new Map(
    players.map((p) => [p.id, { name: displayName(p), image: p.user?.image ?? null }]),
  );

  const parsedSeason = season && season !== ROLLING_SEASON ? Number(season) : undefined;
  // Defaults to the rolling 52-week window (ROLLING_SEASON) - a specific
  // calendar year only wins when explicitly requested and it's one that
  // actually has data (see getSetClubSeasons).
  const activeSeason: SetClubSeason =
    season === ROLLING_SEASON
      ? ROLLING_SEASON
      : parsedSeason && setClubSeasons.includes(parsedSeason)
        ? parsedSeason
        : ROLLING_SEASON;
  const setClubPoints = showSetClubDoubles
    ? await getDoublesSetClubPoints(activeSeason, activeScope, activeGender)
    : showSetClubSingles
      ? await getSinglesSetClubPoints(activeSeason, activeScope, activeGender)
      : [];
  const setClubTrend = showSetClubDoubles
    ? await getDoublesSetClubTrend(activeSeason, activeScope, activeGender)
    : showSetClubSingles
      ? await getSinglesSetClubTrend(activeSeason, activeScope, activeGender)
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

  // Surfaces the "чому мене немає в таблиці" informer pre-opened, but only
  // for a logged-in player who actually isn't in the current table - opening
  // it for everyone would bury the answer under noise for viewers it doesn't
  // apply to, and leaving it always collapsed buries it under the table for
  // exactly the person asking "де я?". Not while a gender filter is on - then
  // the filter itself is why the viewer can be missing, not their match count.
  const viewerMissingFromTable =
    activeGender === "all" && Boolean(viewerPlayer) && !rows.some((row) => row.playerId === viewerPlayer!.id);

  // Only ranked (non-provisional) players - mixing in <10-match players would
  // reintroduce the same "wild outlier from a tiny sample" skew the table
  // segmentation above was built to hide (see docs/CHANGELOG.md 2026-08-04).
  const distributionPoints: DistributionPoint[] = rankedRows
    .map((row) => {
      const player = nameById.get(row.playerId);
      return player ? { playerId: row.playerId, name: player.name, value: row.rating } : null;
    })
    .filter((p): p is DistributionPoint => p !== null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            {t("Рейтинг", "Rating")}
          </h1>
          <p className="text-sm text-foreground/80">
            {t(
              "Індивідуальний рейтинг гравців клубу з урахуванням сили суперників і рахунку геймів.",
              "An individual rating of club players that weighs opponents' strength and the game score.",
            )}
          </p>
        </div>
        <Link href="/rating/compare" className="text-sm font-medium text-primary hover:underline">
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
              href={buildSeasonHref(activeFormat, activeModel, activeScope, activeGender, ROLLING_SEASON)}
              active={activeSeason === ROLLING_SEASON}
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
          {/* Season recap is one card for the whole club (not per format/model), so it only depends on activeSeason being a specific calendar year, not on activeFormat/activeModel. */}
          {activeSeason !== ROLLING_SEASON && (
            <ShareResultButton
              card={{ kind: "season", id: String(activeSeason) }}
              fileName={`set-club-${activeSeason}.png`}
              title={t(`Поділитися підсумками ${activeSeason} року`, `Share the ${activeSeason} season recap`)}
              shareText={t(`${activeSeason} рік у SET.club`, `${activeSeason} at SET.club`)}
            />
          )}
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
                          href={`/players/${row.playerId}`}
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
            {setClubInformerSections(activeFormat, locale, { withPoolSection: true }).map((section) => (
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
                          href={`/players/${row.playerId}`}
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
                            href={`/players/${row.playerId}`}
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
            {ratingInformerSections(locale, { withPoolSection: true }).map((section) => (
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
