import Image from "next/image";
import Link from "@/components/localized-link";

import type { GalleryPhoto } from "@/components/photo-lightbox";
import { tournamentName } from "@/lib/i18n/content";
import { translator } from "@/lib/i18n/locale";
import type { Locale } from "@/lib/i18n/locale";
import type { GalleryTournamentCard } from "@/lib/queries/photos";
import { publicPhotoUrl } from "@/lib/r2";

// Curated HomeGalleryPhoto rows (admin-uploaded via /admin/home, see
// docs/CHANGELOG.md) take priority; the tournament-cover teaser is only a
// fallback for while none have been curated yet, so the section isn't empty
// on a fresh club with no /admin/home uploads.
export function HomeGallery({
  curatedPhotos,
  tournaments,
  locale = "uk",
}: {
  curatedPhotos: GalleryPhoto[];
  tournaments: GalleryTournamentCard[];
  locale?: Locale;
}) {
  if (curatedPhotos.length === 0 && tournaments.length === 0) return null;
  const t = translator(locale);

  return (
    <div className="bg-neutral-950 px-8 py-16 text-white sm:px-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-4xl font-extrabold" style={{ fontFamily: "var(--font-display)" }}>
          {t("Життя клубу", "Club life")}
        </h2>
        <Link href="/gallery" className="text-sm font-semibold text-home-accent hover:underline">
          {t("Усі фото →", "All photos →")}
        </Link>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
        {curatedPhotos.length > 0
          ? curatedPhotos.map((photo) => (
              <Link key={photo.id} href="/gallery" className="group flex flex-col gap-3">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                  <Image
                    src={photo.url}
                    alt={photo.caption ?? t("Життя клубу", "Club life")}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 33vw"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.08]"
                  />
                </div>
                {photo.caption && (
                  <div className="translate-y-1 text-[15px] font-semibold opacity-70 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    {photo.caption}
                  </div>
                )}
              </Link>
            ))
          : tournaments.map((tournament) => (
              <Link
                key={`${tournament.sport}-${tournament.id}`}
                href={tournament.sport === "TENNIS" ? `/gallery/${tournament.id}` : `/gallery/padel/${tournament.id}`}
                className="group flex flex-col gap-3"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                  <Image
                    src={publicPhotoUrl(tournament.coverKey)}
                    alt={tournamentName(tournament, locale)}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 33vw"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.08]"
                  />
                </div>
                <div className="flex translate-y-1 flex-col gap-0.5 opacity-70 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                  <div className="text-[15px] font-semibold">{tournamentName(tournament, locale)}</div>
                  <div className="text-xs text-white/50">
                    {tournament.sport === "TENNIS" ? t("Теніс", "Tennis") : t("Падел", "Padel")}
                  </div>
                </div>
              </Link>
            ))}
      </div>
    </div>
  );
}
