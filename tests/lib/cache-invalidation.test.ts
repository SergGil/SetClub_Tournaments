import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

const { revalidateTagMock } = vi.hoisted(() => ({ revalidateTagMock: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag: revalidateTagMock }));

import { expireCacheTag } from "@/lib/cache-invalidation";

describe("expireCacheTag", () => {
  it("expires the tag immediately via revalidateTag(tag, { expire: 0 }) - the route-handler-safe updateTag", () => {
    expireCacheTag("stats");
    expect(revalidateTagMock).toHaveBeenCalledWith("stats", { expire: 0 });
  });
});

describe("action modules", () => {
  // Regression guard: /api/v1 route handlers call into these - the *-core.ts
  // modules, and plain "use server" actions too (participants, groups,
  // randomizer commits all take a `request` for the mobile app). There Next's
  // updateTag throws AFTER the write has committed, so the mobile app got a
  // 500 for a saved change. The 2026-11-13 fix only covered *-core.ts and
  // missed 20 such calls elsewhere, so this checks every action module.
  // See src/lib/cache-invalidation.ts.
  const actionsDir = path.join(process.cwd(), "src/lib/actions");
  const actionFiles = readdirSync(actionsDir).filter((name) => name.endsWith(".ts"));

  it("finds the action modules to check", () => {
    expect(actionFiles.filter((name) => name.endsWith("-core.ts")).length).toBeGreaterThanOrEqual(6);
    expect(actionFiles).toContain("tournaments.ts");
    expect(actionFiles).toContain("randomize-singles.ts");
  });

  it.each(actionFiles)("%s never calls updateTag", (name) => {
    const source = readFileSync(path.join(actionsDir, name), "utf8");
    expect(source).not.toMatch(/\bupdateTag\s*\(/);
  });

  // Entries under STATS_CACHE_TAG / PADEL_STATS_CACHE_TAG live for an hour
  // (STATS_CACHE_REVALIDATE_SECONDS), so a write that forgets to expire the
  // tag shows stale stats and ratings for up to an hour, not a minute as with
  // the old 60 s window. Every function in an action module that writes a
  // table those entries read must expire a tag itself, or be listed here with
  // the reason it doesn't have to.
  const STATS_TABLE_WRITE =
    /\b(?:prisma|tx)\.(?:match|matchSet|matchPlayer|tournament|tournamentParticipant|tournamentGroup|tournamentGroupMember|player|padelMatch|padelMatchSet|padelMatchPlayer|padelTournament|padelTournamentParticipant|padelTournamentGroup|padelTournamentGroupMember)\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\b/;
  const NO_EXPIRY_NEEDED: Record<string, string> = {
    "matches-core.ts propagateLineupChange": "helper; its only caller, updateMatchCore, expires the tag",
    "padel-matches-core.ts propagateLineupChange": "helper; its only caller, updatePadelMatchCore, expires the tag",
    "players-core.ts createPlayerCore": "a new player has no matches or tournament entries yet",
    "players-core.ts deletePlayerCore": "deletes only a player with no matches or tournament entries",
    "players-core.ts linkPlayerCore": "changes only the account link (userId, email), which no stats cache reads",
    "players-core.ts unlinkPlayerCore": "changes only the account link (userId, email), which no stats cache reads",
  };

  /** Top-level functions of a module that write a stats table, as "file name" keys with their source. */
  function statsWriters(name: string): [key: string, body: string][] {
    const source = readFileSync(path.join(actionsDir, name), "utf8");
    return source
      .split(/\r?\n(?=(?:export )?(?:async )?function \w)/)
      .map((chunk) => [chunk.match(/^(?:export )?(?:async )?function (\w+)/)?.[1], chunk] as const)
      .filter((entry): entry is readonly [string, string] => entry[0] !== undefined && STATS_TABLE_WRITE.test(entry[1]))
      .map(([fn, body]) => [`${name} ${fn}`, body]);
  }

  it("finds the stats writers to check", () => {
    const keys = actionFiles.flatMap((name) => statsWriters(name).map(([key]) => key));
    expect(keys).toContain("matches-core.ts saveScoreCore");
    expect(keys).toContain("tournaments.ts setParticipantGroupAction");
    expect(keys).toContain("players-core.ts updatePlayerCore");
    // Every allowlist entry is still a real writer - a stale entry would hide nothing but mislead.
    for (const key of Object.keys(NO_EXPIRY_NEEDED)) expect(keys).toContain(key);
  });

  it.each(actionFiles)("every function in %s that writes a stats table expires a stats cache tag", (name) => {
    const missing = statsWriters(name)
      .filter(([key, body]) => !(key in NO_EXPIRY_NEEDED) && !/\bexpireCacheTag\s*\(/.test(body))
      .map(([key]) => key);
    expect(missing, "call expireCacheTag(STATS_CACHE_TAG / PADEL_STATS_CACHE_TAG) after the write").toEqual([]);
  });
});
