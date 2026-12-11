import { describe, expect, it } from "vitest";

import { buildPlayerAchievements } from "@/lib/achievements";
import type { AchievementSport } from "@/lib/achievements";
import { localizeAchievement } from "@/lib/i18n/achievements";

const CYRILLIC = /[а-яіїєґ]/i;

/** Every badge any player can see: both sports, both genders, hidden ones included. */
function fullCatalog() {
  const sports: AchievementSport[] = ["tennis", "padel"];
  const genders = ["MALE", "FEMALE"] as const;
  const all = sports.flatMap((sport) =>
    genders.flatMap((gender) => buildPlayerAchievements([], { sport, gender, hidden: new Set() })),
  );
  return [...new Map(all.map((badge) => [badge.id, badge])).values()];
}

describe("localizeAchievement", () => {
  const catalog = fullCatalog();

  it("covers the whole catalog", () => {
    expect(catalog.length).toBeGreaterThan(20);
  });

  // A new badge without an English entry would show Ukrainian on /en.
  it("has English text for every badge", () => {
    for (const badge of catalog) {
      const english = localizeAchievement(badge, "en");
      expect(english.label, badge.id).not.toMatch(CYRILLIC);
      expect(english.description, badge.id).not.toMatch(CYRILLIC);
    }
  });

  it("keeps everything but the text", () => {
    const badge = { ...catalog[0], earned: true, earnedAt: "2026-05-01" };
    expect(localizeAchievement(badge, "en")).toMatchObject({ id: badge.id, earned: true, earnedAt: "2026-05-01" });
    expect(localizeAchievement(badge, "uk")).toBe(badge);
  });

  it("words the placement badges", () => {
    const champion = catalog.find((badge) => badge.id === "champion-womens-tennis-doubles")!;
    expect(localizeAchievement(champion, "en")).toMatchObject({
      label: "Champion: women's tennis, doubles",
      description: "Won a doubles women's tennis tournament",
    });
  });
});
