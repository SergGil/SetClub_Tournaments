import { describe, expect, it, vi } from "vitest";

import sitemap from "@/app/sitemap";
import { PADEL_IS_PUBLIC } from "@/lib/site";

vi.mock("@/lib/queries/tournaments", () => ({
  getTournaments: async () => [{ id: "t1", updatedAt: new Date("2026-12-01") }],
}));
vi.mock("@/lib/queries/padel-tournaments", () => ({
  getPadelTournaments: async () => [{ id: "pt1", updatedAt: new Date("2026-12-01") }],
}));
vi.mock("@/lib/queries/players", () => ({
  getPlayers: async () => [
    { id: "tennis-only", sports: "TENNIS" },
    { id: "both", sports: "BOTH" },
    { id: "padel-only", sports: "PADEL" },
  ],
}));
vi.mock("@/lib/queries/news", () => ({
  getNewsPosts: async () => [{ id: "n1", updatedAt: new Date("2026-12-01") }],
}));
vi.mock("@/lib/queries/photos", () => ({
  getTournamentsWithPhotosAcrossSports: async () => ({ tournaments: [{ id: "t1", sport: "TENNIS" }] }),
}));

async function paths(): Promise<string[]> {
  return (await sitemap()).map((entry) => new URL(entry.url).pathname);
}

describe("sitemap", () => {
  it("lists the public pages, tennis profiles and tournaments", async () => {
    const list = await paths();
    expect(list).toEqual(
      expect.arrayContaining(["/", "/tennis/pricing", "/tournaments/t1", "/players/tennis-only", "/players/both", "/news/n1", "/gallery/t1"]),
    );
    expect(list).not.toContain("/players/padel-only");
  });

  // docs/I18N.md: every page is offered in both languages, each entry naming
  // both versions, so Google finds the English pages straight away.
  it("lists every page in English too, each with its language pair", async () => {
    const entries = await sitemap();
    const list = entries.map((entry) => new URL(entry.url).pathname);
    expect(list).toEqual(expect.arrayContaining(["/en", "/en/tennis/pricing", "/en/tournaments/t1", "/en/news/n1"]));
    expect(list.filter((path) => path === "/en" || path.startsWith("/en/"))).toHaveLength(entries.length / 2);

    const pricing = entries.filter((entry) => entry.url.endsWith("/tennis/pricing"));
    expect(pricing).toHaveLength(2);
    for (const entry of pricing) {
      const languages = entry.alternates?.languages as Record<string, string>;
      expect(new URL(languages.uk).pathname).toBe("/tennis/pricing");
      expect(new URL(languages.en).pathname).toBe("/en/tennis/pricing");
      expect(languages["x-default"]).toBe(languages.uk);
    }
  });

  // Padel is closed to visitors - its pages are noindex (src/app/padel/layout.tsx)
  // and must not be offered to search engines here either.
  it.runIf(!PADEL_IS_PUBLIC)("leaves out every /padel page while padel is closed", async () => {
    const list = await paths();
    expect(list.filter((path) => path === "/padel" || path.startsWith("/padel/"))).toEqual([]);
  });
});
