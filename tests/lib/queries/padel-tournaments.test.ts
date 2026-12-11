import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    padelTournament: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
    padelTournamentParticipant: { findMany: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

import {
  getAllPadelTournamentParticipants,
  getPadelSeasonTournamentCount,
  getPadelTournamentById,
  getPadelTournaments,
  getPadelTournamentsPage,
} from "@/lib/queries/padel-tournaments";

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.padelTournament.findMany.mockResolvedValue([]);
  prismaMock.padelTournament.count.mockResolvedValue(0);
});

describe("getPadelTournaments", () => {
  it("orders newest-first with participant/match counts", async () => {
    await getPadelTournaments();
    expect(prismaMock.padelTournament.findMany).toHaveBeenCalledWith({
      orderBy: { startDate: "desc" },
      include: { _count: { select: { participants: true, matches: true } } },
    });
  });
});

describe("getPadelTournamentsPage", () => {
  it("defaults to sorting by startDate descending", async () => {
    await getPadelTournamentsPage(20);
    expect(prismaMock.padelTournament.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, orderBy: { startDate: "desc" } }),
    );
  });

  it("sorts by participant count when asked", async () => {
    await getPadelTournamentsPage(20, undefined, { key: "participants", dir: "asc" });
    expect(prismaMock.padelTournament.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { participants: { _count: "asc" } } }),
    );
  });

  it("sorts by match count when asked", async () => {
    await getPadelTournamentsPage(20, undefined, { key: "matches", dir: "desc" });
    expect(prismaMock.padelTournament.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { matches: { _count: "desc" } } }),
    );
  });

  it("filters by name (Ukrainian or English) when a query is given", async () => {
    await getPadelTournamentsPage(20, "Кубок");
    expect(prismaMock.padelTournament.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { name: { contains: "Кубок", mode: "insensitive" } },
            { nameEn: { contains: "Кубок", mode: "insensitive" } },
          ],
        },
      }),
    );
    expect(prismaMock.padelTournament.count).toHaveBeenCalledWith({
      where: {
        OR: [
          { name: { contains: "Кубок", mode: "insensitive" } },
          { nameEn: { contains: "Кубок", mode: "insensitive" } },
        ],
      },
    });
  });

  it("returns both the page and the total count", async () => {
    prismaMock.padelTournament.findMany.mockResolvedValueOnce([{ id: "t1" }]);
    prismaMock.padelTournament.count.mockResolvedValueOnce(9);
    const result = await getPadelTournamentsPage(1);
    expect(result).toEqual({ tournaments: [{ id: "t1" }], total: 9 });
  });
});

describe("getPadelSeasonTournamentCount", () => {
  it("counts completed Padel tournaments whose startDate falls in the given calendar year (UTC)", async () => {
    prismaMock.padelTournament.count.mockResolvedValueOnce(2);
    const result = await getPadelSeasonTournamentCount(2026);
    expect(prismaMock.padelTournament.count).toHaveBeenCalledWith({
      where: {
        status: "COMPLETED",
        startDate: { gte: new Date("2026-01-01T00:00:00.000Z"), lt: new Date("2027-01-01T00:00:00.000Z") },
      },
    });
    expect(result).toBe(2);
  });
});

describe("getPadelTournamentById / getAllPadelTournamentParticipants", () => {
  it("looks up a tournament with its roster", async () => {
    await getPadelTournamentById("t1");
    expect(prismaMock.padelTournament.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "t1" } }),
    );
  });

  it("fetches every participation club-wide, newest tournament first", async () => {
    await getAllPadelTournamentParticipants();
    expect(prismaMock.padelTournamentParticipant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ tournament: { startDate: "desc" } }, { joinedAt: "asc" }] }),
    );
  });
});
