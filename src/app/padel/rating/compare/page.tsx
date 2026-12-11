import type { Metadata } from "next";

import Link from "@/components/localized-link";

import { PageHeroGlow } from "@/components/page-hero-glow";
import { PillFilterGroup, PillFilterLink } from "@/components/pill-filter";
import { CompareRow, PlayerHead } from "@/components/player-compare-card";
import { PlayerCompareForm } from "@/components/player-compare-form";
import { RatingCompareChart } from "@/components/rating-compare-chart";
import { Card, CardContent } from "@/components/ui/card";
import { buildHeadToHeadMatrix, headToHeadCell } from "@/lib/head-to-head";
import { pick } from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { getAllPadelPlayerStats, getPadelHeadToHeadMatchRows } from "@/lib/padel-stats";
import { displayName } from "@/lib/player-display";
import { getPlayers } from "@/lib/queries/players";
import {
  getPadelDoublesRatings,
  getPadelSinglesRatings,
  getPlayerPadelRatingHistory,
} from "@/lib/rating/padel-ratings-data";
import { doublesRatingCard, singlesRatingCard } from "@/lib/rating/rating-card";
import type { RatingCard } from "@/lib/rating/rating-card";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return {
    title: t("Порівняння гравців (Падел)", "Compare players (Padel)"),
    alternates: localeAlternates("/padel/rating/compare", locale),
  };
}

const FORMAT_FILTERS = [
  { value: "singles", label: { uk: "Одиночні", en: "Singles" } },
  { value: "doubles", label: { uk: "Парні", en: "Doubles" } },
] as const;

const POOL_FILTERS = [
  { value: "general", label: { uk: "Усі", en: "All" } },
  { value: "women", label: { uk: "Жіночий", en: "Women's" } },
] as const;

function buildHref(a: string, b: string, format: string, pool: string) {
  const params = new URLSearchParams();
  if (a) params.set("a", a);
  if (b) params.set("b", b);
  if (format !== "singles") params.set("format", format);
  if (pool !== "general") params.set("pool", pool);
  const qs = params.toString();
  return qs ? `/padel/rating/compare?${qs}` : "/padel/rating/compare";
}

export default async function ComparePadelPlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string; format?: string; pool?: string }>;
}) {
  const { a: aParam, b: bParam, format, pool } = await searchParams;
  const { locale, t } = await getTranslator();
  const activeFormat = format === "doubles" ? "doubles" : "singles";
  // "general" excludes women-only tournaments entirely - the women's pool only shows when requested (docs/RATING.md).
  const scope = pool === "women" ? "women" : "general";
  const matchType = activeFormat === "doubles" ? "DOUBLES" : "SINGLES";

  const players = await getPlayers();
  const nameById = new Map(
    players.map((p) => [p.id, { name: displayName(p), image: p.user?.image ?? null }]),
  );
  const playerOptions = players
    .map((p) => ({ id: p.id, name: displayName(p) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const idA = aParam && nameById.has(aParam) ? aParam : "";
  const idB = bParam && nameById.has(bParam) && bParam !== idA ? bParam : "";
  const ready = Boolean(idA && idB);

  const comparison = ready
    ? await (async () => {
        const [statsMap, historyA, historyB, h2hRows] = await Promise.all([
          getAllPadelPlayerStats(matchType),
          getPlayerPadelRatingHistory(idA, matchType, scope),
          getPlayerPadelRatingHistory(idB, matchType, scope),
          getPadelHeadToHeadMatchRows(matchType),
        ]);

        // Kept as two branches - see the tennis /rating/compare page's own
        // comment on this same pattern for why.
        let ratingA: RatingCard | null;
        let ratingB: RatingCard | null;
        if (activeFormat === "doubles") {
          const rows = await getPadelDoublesRatings(scope);
          const rowA = rows.find((r) => r.playerId === idA);
          const rowB = rows.find((r) => r.playerId === idB);
          ratingA = rowA ? doublesRatingCard(rowA) : null;
          ratingB = rowB ? doublesRatingCard(rowB) : null;
        } else {
          const rows = await getPadelSinglesRatings(scope);
          const rowA = rows.find((r) => r.playerId === idA);
          const rowB = rows.find((r) => r.playerId === idB);
          ratingA = rowA ? singlesRatingCard(rowA) : null;
          ratingB = rowB ? singlesRatingCard(rowB) : null;
        }

        const matrix = buildHeadToHeadMatrix(h2hRows, [idA, idB]);
        const cell = headToHeadCell(matrix, idA, idB);

        return {
          ratingA,
          ratingB,
          statsA: statsMap.get(idA) ?? null,
          statsB: statsMap.get(idB) ?? null,
          historyA,
          historyB,
          h2h: cell ? { winsA: cell.wins, winsB: cell.losses } : null,
        };
      })()
    : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow variant="padel" />

      <Link href="/padel/rating" className="text-sm text-foreground/80 hover:text-foreground">
        {t("← Рейтинг (Падел)", "← Rating (Padel)")}
      </Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Порівняння гравців (Падел)", "Compare players (Padel)")}
        </h1>
        <p className="text-sm text-foreground/80">
          {t(
            "Рейтинг у часі й особисті зустрічі двох гравців поруч.",
            "Two players side by side: rating over time and head-to-head.",
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <PillFilterGroup>
          {FORMAT_FILTERS.map((filter) => (
            <PillFilterLink
              key={filter.value}
              href={buildHref(idA, idB, filter.value, scope)}
              active={filter.value === activeFormat}
            >
              {pick(filter.label, locale)}
            </PillFilterLink>
          ))}
        </PillFilterGroup>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("Категорія:", "Category:")}</span>
          <PillFilterGroup>
            {POOL_FILTERS.map((filter) => (
              <PillFilterLink
                key={filter.value}
                href={buildHref(idA, idB, activeFormat, filter.value)}
                active={filter.value === scope}
              >
                {pick(filter.label, locale)}
              </PillFilterLink>
            ))}
          </PillFilterGroup>
        </div>
        <PlayerCompareForm players={playerOptions} selectedA={idA} selectedB={idB} format={activeFormat} pool={scope} />
      </div>

      {!ready && (
        <p className="text-foreground/80">
          {t("Оберіть двох гравців вище, щоб порівняти їхній рейтинг.", "Pick two players above to compare their ratings.")}
        </p>
      )}

      {ready && comparison && (!comparison.ratingA || !comparison.ratingB) && (
        <p className="text-foreground/80">
          {t(
            `У ${activeFormat === "singles" ? "одиночному" : "парному"} форматі один із гравців ще не зіграв жодного матчу.`,
            `One of the players hasn't played a ${activeFormat === "singles" ? "singles" : "doubles"} match yet.`,
          )}
        </p>
      )}

      {ready && comparison && comparison.ratingA && comparison.ratingB && (
        <Card>
          <CardContent className="flex flex-col gap-5 p-4 sm:p-6">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <PlayerHead
                profileBasePath="/padel/players"
                id={idA}
                name={nameById.get(idA)!.name}
                image={nameById.get(idA)!.image}
                rating={comparison.ratingA}
                align="left"
              />
              <span
                className="text-lg font-extrabold text-muted-foreground"
                style={{ fontFamily: "var(--font-display)" }}
              >
                VS
              </span>
              <PlayerHead
                profileBasePath="/padel/players"
                id={idB}
                name={nameById.get(idB)!.name}
                image={nameById.get(idB)!.image}
                rating={comparison.ratingB}
                align="right"
              />
            </div>

            <RatingCompareChart seriesA={comparison.historyA} seriesB={comparison.historyB} />
            <div className="flex items-center justify-center gap-5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3 rounded-full" style={{ backgroundColor: "var(--primary)" }} />
                {nameById.get(idA)!.name}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3 rounded-full" style={{ backgroundColor: "var(--compare-secondary)" }} />
                {nameById.get(idB)!.name}
              </span>
            </div>

            <div className="flex flex-col">
              <CompareRow
                label={t("Рейтинг", "Rating")}
                valueA={`${comparison.ratingA.rating} ±${comparison.ratingA.spread}`}
                valueB={`${comparison.ratingB.rating} ±${comparison.ratingB.spread}`}
                better={
                  comparison.ratingA.rating === comparison.ratingB.rating
                    ? null
                    : comparison.ratingA.rating > comparison.ratingB.rating
                      ? "a"
                      : "b"
                }
              />
              <CompareRow
                label={t("Матчів", "Matches")}
                valueA={comparison.ratingA.matchesPlayed}
                valueB={comparison.ratingB.matchesPlayed}
              />
              {comparison.statsA && comparison.statsB && (
                <CompareRow
                  label="Win rate"
                  valueA={`${comparison.statsA.winPct}%`}
                  valueB={`${comparison.statsB.winPct}%`}
                  better={
                    comparison.statsA.winPct === comparison.statsB.winPct
                      ? null
                      : comparison.statsA.winPct > comparison.statsB.winPct
                        ? "a"
                        : "b"
                  }
                />
              )}
              {comparison.h2h ? (
                <CompareRow
                  label={t("Особисті зустрічі", "Head-to-head")}
                  valueA={comparison.h2h.winsA}
                  valueB={comparison.h2h.winsB}
                  better={
                    comparison.h2h.winsA === comparison.h2h.winsB
                      ? null
                      : comparison.h2h.winsA > comparison.h2h.winsB
                        ? "a"
                        : "b"
                  }
                />
              ) : (
                <p className="border-t py-3 text-center text-sm text-muted-foreground">
                  {t("Ще не грали одне проти одного.", "They haven't played each other yet.")}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
