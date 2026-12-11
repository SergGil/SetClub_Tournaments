import { prisma } from "@/lib/db";
import { publicPhotoUrl } from "@/lib/r2";

/** Padel twin of queries/photos.ts#getPhotosByTournament. */
export async function getPhotosByPadelTournament(tournamentId: string) {
  const photos = await prisma.padelPhoto.findMany({
    where: { tournamentId },
    orderBy: { createdAt: "desc" },
    select: { id: true, key: true, caption: true, isCover: true },
  });

  return photos.map((photo) => ({
    id: photo.id,
    url: publicPhotoUrl(photo.key),
    caption: photo.caption,
    isCover: photo.isCover,
  }));
}

/** Padel twin of queries/photos.ts#getTournamentsWithPhotos. */
export function getPadelTournamentsWithPhotos(query?: string) {
  return prisma.padelTournament.findMany({
    where: {
      photos: { some: {} },
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" as const } },
              { nameEn: { contains: query, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { startDate: "desc" },
    select: {
      id: true,
      name: true,
      nameEn: true,
      startDate: true,
      endDate: true,
      photos: { orderBy: [{ isCover: "desc" }, { createdAt: "desc" }], take: 1, select: { key: true } },
      _count: { select: { photos: true } },
    },
  });
}
