import type { Metadata } from "next";

import Link from "@/components/localized-link";

import { LoadMore } from "@/components/load-more";
import { PageHeroGlow } from "@/components/page-hero-glow";
import { PillFilterGroup, PillFilterLink } from "@/components/pill-filter";
import { SearchInput } from "@/components/search-input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateUTC } from "@/lib/date-format";
import { tournamentName } from "@/lib/i18n/content";
import { type Localized, pick } from "@/lib/i18n/locale";
import { getLocale, getTranslator } from "@/lib/i18n/server";
import { parseShowParam } from "@/lib/load-more";
import { countLabel, MATCH_FORMS, PARTICIPANT_FORMS, TOURNAMENT_FORMS } from "@/lib/pluralize";
import { getTournamentsPage } from "@/lib/queries/tournaments";
import { sectionPageMetadata, sectionSeo } from "@/lib/section-seo";
import {
  COURT_SURFACE_VARIANT,
  courtSurfaceLabel,
  TOURNAMENT_STATUS_VARIANT,
  tournamentFormatLabel,
  tournamentStatusLabel,
} from "@/lib/validation/tournament";
import type { TournamentFormat } from "@/lib/validation/tournament";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return sectionPageMetadata(sectionSeo("tournaments", locale), locale);
}

const PAGE_SIZE = 20;

// MIXED tournaments show up under "Усі" but get no dedicated pill of their
// own - same "only the two most common formats get a tab" choice as /rating.
const FORMAT_FILTERS: { value: TournamentFormat | undefined; label: Localized }[] = [
  { value: undefined, label: { uk: "Усі", en: "All" } },
  { value: "SINGLES", label: { uk: "Одиночні", en: "Singles" } },
  { value: "DOUBLES", label: { uk: "Парні", en: "Doubles" } },
];

function buildHref(shown: number, query: string | undefined, format: TournamentFormat | undefined): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (format) params.set("format", format);
  if (shown !== PAGE_SIZE) params.set("show", String(shown));
  const qs = params.toString();
  return qs ? `/tournaments?${qs}` : "/tournaments";
}

export default async function TournamentsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; q?: string; format?: string }>;
}) {
  const { show: showParam, q: query, format: formatParam } = await searchParams;
  const shown = parseShowParam(showParam, PAGE_SIZE);
  const activeFormat: TournamentFormat | undefined =
    formatParam === "SINGLES" || formatParam === "DOUBLES" ? formatParam : undefined;
  const [{ tournaments, total }, { locale, t }] = await Promise.all([
    getTournamentsPage(shown, query, undefined, activeFormat),
    getTranslator(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeroGlow />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Турніри", "Tournaments")}
        </h1>
        <SearchInput placeholder={t("Пошук турніру…", "Search tournaments…")} defaultValue={query} />
      </div>

      <PillFilterGroup>
        {FORMAT_FILTERS.map((filter) => (
          <PillFilterLink
            key={filter.value ?? "all"}
            href={buildHref(PAGE_SIZE, query, filter.value)}
            active={filter.value === activeFormat}
          >
            {pick(filter.label, locale)}
          </PillFilterLink>
        ))}
      </PillFilterGroup>

      <div className="grid gap-4 sm:grid-cols-2">
        {tournaments.map((tournament) => (
          <Link key={tournament.id} href={`/tournaments/${tournament.id}`}>
            <Card className="h-full transition-colors hover:border-primary">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">{tournamentName(tournament, locale)}</CardTitle>
                  <div className="flex items-center gap-1.5">
                    {tournament.isWomensOnly && <Badge variant="accent">{t("Жіночий", "Women's")}</Badge>}
                    <Badge variant={TOURNAMENT_STATUS_VARIANT[tournament.status]}>
                      {tournamentStatusLabel(tournament.status, locale)}
                    </Badge>
                    <Badge variant={COURT_SURFACE_VARIANT[tournament.surface]}>
                      {courtSurfaceLabel(tournament.surface, locale)}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
                <p>{tournamentFormatLabel(tournament.format, locale)}</p>
                <p>
                  {formatDateUTC(tournament.startDate)} – {formatDateUTC(tournament.endDate)}
                </p>
                <p>
                  {countLabel(tournament._count.participants, PARTICIPANT_FORMS, locale)} ·{" "}
                  {countLabel(tournament._count.matches, MATCH_FORMS, locale)}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
        {tournaments.length === 0 && (
          <p className="text-foreground/80">
            {query
              ? t(`Нічого не знайдено за запитом «${query}».`, `Nothing found for “${query}”.`)
              : activeFormat
                ? t(
                    `Ще немає жодного турніру формату «${tournamentFormatLabel(activeFormat, locale)}».`,
                    `No ${tournamentFormatLabel(activeFormat, locale).toLowerCase()} tournaments yet.`,
                  )
                : t("Ще немає жодного турніру.", "No tournaments yet.")}
          </p>
        )}
      </div>
      <LoadMore
        shown={tournaments.length}
        total={total}
        href={buildHref(shown + PAGE_SIZE, query, activeFormat)}
        label={t(
          `Показано ${tournaments.length} з ${countLabel(total, TOURNAMENT_FORMS)}`,
          `Showing ${tournaments.length} of ${countLabel(total, TOURNAMENT_FORMS, "en")}`,
        )}
      />
    </div>
  );
}
