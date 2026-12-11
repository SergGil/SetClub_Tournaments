import { PhotoLightbox } from "@/components/photo-lightbox";
import { deletePadelPhotoAction, setPadelTournamentCoverPhotoAction } from "@/lib/actions/padel-photos";
import type { Locale } from "@/lib/i18n/locale";
import { getPhotosByPadelTournament } from "@/lib/queries/padel-photos";

/** Padel twin of tournament-gallery.tsx. */
export async function PadelTournamentGallery({
  tournamentId,
  canManage,
  locale = "uk",
}: {
  tournamentId: string;
  canManage: boolean;
  locale?: Locale;
}) {
  const photos = await getPhotosByPadelTournament(tournamentId);

  if (photos.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-lg font-semibold">{locale === "en" ? "Photos" : "Фото"}</h2>
      <PhotoLightbox photos={photos} canManage={canManage} deleteAction={deletePadelPhotoAction}
        setCoverAction={setPadelTournamentCoverPhotoAction}
      />
    </section>
  );
}
