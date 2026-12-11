import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/localized-link";

import { LoadMore } from "@/components/load-more";
import { SearchInput } from "@/components/search-input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateUTC } from "@/lib/date-format";
import { tournamentName } from "@/lib/i18n/content";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { parseShowParam } from "@/lib/load-more";
import { countLabel, PHOTO_FORMS, TOURNAMENT_FORMS } from "@/lib/pluralize";
import { getTournamentsWithPhotosAcrossSports } from "@/lib/queries/photos";
import { publicPhotoUrl } from "@/lib/r2";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getTranslator();
  return { title: t("Фото", "Photos"), alternates: localeAlternates("/gallery", locale) };
}

const PAGE_SIZE = 24;

function buildHref(shown: number, query: string | undefined): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (shown !== PAGE_SIZE) params.set("show", String(shown));
  const qs = params.toString();
  return qs ? `/gallery?${qs}` : "/gallery";
}

/** One merged, chronologically sorted feed across both sports - see getTournamentsWithPhotosAcrossSports. */
export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; q?: string }>;
}) {
  const { show: showParam, q: query } = await searchParams;
  const shown = parseShowParam(showParam, PAGE_SIZE);
  const [{ tournaments, total }, { locale, t }] = await Promise.all([
    getTournamentsWithPhotosAcrossSports(shown, query),
    getTranslator(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {t("Фото", "Photos")}
        </h1>
        <SearchInput placeholder={t("Пошук турніру…", "Search tournaments…")} defaultValue={query} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        {tournaments.map((tournament) => (
          <Link
            key={`${tournament.sport}-${tournament.id}`}
            href={tournament.sport === "TENNIS" ? `/gallery/${tournament.id}` : `/gallery/padel/${tournament.id}`}
          >
            <Card className="h-full transition-colors hover:border-primary">
              <div className="relative aspect-video">
                <Image
                  src={publicPhotoUrl(tournament.coverKey)}
                  alt={tournamentName(tournament, locale)}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 33vw"
                  className="object-cover"
                />
              </div>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base">{tournamentName(tournament, locale)}</CardTitle>
                  <Badge variant={tournament.sport === "TENNIS" ? "secondary" : "teal"}>
                    {tournament.sport === "TENNIS" ? t("Теніс", "Tennis") : t("Падел", "Padel")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
                <p>
                  {formatDateUTC(tournament.startDate)} – {formatDateUTC(tournament.endDate)}
                </p>
                <p>{countLabel(tournament.photoCount, PHOTO_FORMS, locale)}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
        {tournaments.length === 0 && (
          <p className="text-foreground/80">
            {query
              ? t(`Нічого не знайдено за запитом «${query}».`, `Nothing found for “${query}”.`)
              : t("Ще немає фото жодного турніру.", "No tournament photos yet.")}
          </p>
        )}
      </div>
      <LoadMore
        shown={tournaments.length}
        total={total}
        href={buildHref(shown + PAGE_SIZE, query)}
        label={t(
          `Показано ${tournaments.length} з ${countLabel(total, TOURNAMENT_FORMS)}`,
          `Showing ${tournaments.length} of ${countLabel(total, TOURNAMENT_FORMS, locale)}`,
        )}
      />
    </div>
  );
}
