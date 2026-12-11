import { PhotoLightbox } from "@/components/photo-lightbox";
import { deletePhotoAction, setTournamentCoverPhotoAction } from "@/lib/actions/photos";
import type { Locale } from "@/lib/i18n/locale";
import { getPhotosByTournament } from "@/lib/queries/photos";

export async function TournamentGallery({
  tournamentId,
  canManage,
  locale = "uk",
}: {
  tournamentId: string;
  canManage: boolean;
  locale?: Locale;
}) {
  const photos = await getPhotosByTournament(tournamentId);

  if (photos.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-lg font-semibold">{locale === "en" ? "Photos" : "Фото"}</h2>
      <PhotoLightbox photos={photos} canManage={canManage} deleteAction={deletePhotoAction}
        setCoverAction={setTournamentCoverPhotoAction}
      />
    </section>
  );
}
