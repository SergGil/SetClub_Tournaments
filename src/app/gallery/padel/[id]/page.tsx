import type { Metadata } from "next";
import Link from "@/components/localized-link";
import { notFound } from "next/navigation";

import { PhotoLightbox } from "@/components/photo-lightbox";
import { deletePadelPhotoAction, setPadelTournamentCoverPhotoAction } from "@/lib/actions/padel-photos";
import { formatDateUTC } from "@/lib/date-format";
import { tournamentName } from "@/lib/i18n/content";
import { localeAlternates } from "@/lib/i18n/seo";
import { getTranslator } from "@/lib/i18n/server";
import { isDomainAdmin } from "@/lib/permissions";
import { getPhotosByPadelTournament } from "@/lib/queries/padel-photos";
import { getPadelTournamentById } from "@/lib/queries/padel-tournaments";

/** Padel twin of gallery/[id]/page.tsx. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const [tournament, { locale, t }] = await Promise.all([getPadelTournamentById(id), getTranslator()]);
  if (!tournament) return { title: t("Фото", "Photos") };
  return {
    title: `${t("Фото", "Photos")} — ${tournamentName(tournament, locale)}`,
    alternates: localeAlternates(`/gallery/padel/${id}`, locale),
  };
}

export default async function PadelTournamentGalleryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [tournament, photos, canManage] = await Promise.all([
    getPadelTournamentById(id),
    getPhotosByPadelTournament(id),
    isDomainAdmin("PADEL"),
  ]);
  if (!tournament) notFound();
  const { locale, t } = await getTranslator();

  return (
    <div className="flex flex-col gap-6">
      <Link href="/gallery" className="text-sm text-foreground/80 hover:text-foreground">
        {t("← Усі фото", "← All photos")}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            {tournamentName(tournament, locale)}
          </h1>
          <p className="mt-1 text-sm text-foreground/80">
            {formatDateUTC(tournament.startDate)} – {formatDateUTC(tournament.endDate)}
          </p>
        </div>
        <Link
          href={`/padel/tournaments/${tournament.id}`}
          className="text-sm text-foreground/80 hover:text-foreground"
        >
          {t("Перейти до турніру →", "Go to the tournament →")}
        </Link>
      </div>

      {photos.length > 0 ? (
        <PhotoLightbox
          photos={photos}
          canManage={canManage}
          deleteAction={deletePadelPhotoAction}
          setCoverAction={setPadelTournamentCoverPhotoAction}
        />
      ) : (
        <p className="text-foreground/80">{t("У цього турніру ще немає фото.", "This tournament has no photos yet.")}</p>
      )}
    </div>
  );
}
