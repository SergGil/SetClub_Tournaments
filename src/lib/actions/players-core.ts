import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { logAudit } from "@/lib/audit";
import { expireCacheTag } from "@/lib/cache-invalidation";
import { prisma } from "@/lib/db";
import { PADEL_STATS_CACHE_TAG } from "@/lib/padel-stats";
import { requireDomainsAdmin } from "@/lib/permissions";
import { STATS_CACHE_TAG } from "@/lib/stats";
import {
  isForeignKeyError,
  isRecordNotFoundError,
  isUniqueConstraintError,
  uniqueConstraintTarget,
} from "@/lib/prisma-errors";
import type { PlayerFormInput } from "@/lib/validation/player";

export type ActionState = { error?: string; success?: boolean; fieldErrors?: Record<string, string> };

/** Shared by createPlayerAction (web form) and POST /api/v1/players (mobile) - see docs/MOBILE_API.md. */
export async function createPlayerCore(
  session: Awaited<ReturnType<typeof requireDomainsAdmin>>,
  data: PlayerFormInput,
): Promise<ActionState> {
  let player;
  try {
    player = await prisma.player.create({ data });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { error: "Гравець з таким email вже існує", fieldErrors: { email: "Такий email вже зайнятий" } };
    }
    throw error;
  }

  after(() => logAudit(session.user, {
    action: "player.create",
    entityType: "Player",
    entityId: player.id,
    summary: `Створено гравця "${player.name}"`,
  }));

  revalidatePath("/admin/players");
  revalidatePath("/players");
  revalidatePath("/padel/players");
  return { success: true };
}

/** Shared by updatePlayerAction (web form) and PATCH /api/v1/players/[id] (mobile) - see docs/MOBILE_API.md. */
export async function updatePlayerCore(
  session: Awaited<ReturnType<typeof requireDomainsAdmin>>,
  id: string,
  data: PlayerFormInput,
): Promise<ActionState> {
  try {
    await prisma.player.update({ where: { id }, data });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { error: "Гравець з таким email вже існує", fieldErrors: { email: "Такий email вже зайнятий" } };
    }
    if (isRecordNotFoundError(error)) {
      return { error: "Гравця не знайдено — можливо, його вже видалили" };
    }
    throw error;
  }

  after(() => logAudit(session.user, {
    action: "player.update",
    entityType: "Player",
    entityId: id,
    summary: `Оновлено гравця "${data.name}"`,
  }));

  revalidatePath("/admin/players");
  revalidatePath("/players");
  revalidatePath("/padel/players");
  revalidatePath(`/players/${id}`);
  revalidatePath(`/padel/players/${id}`);
  // Gender decides who the women's-pool lists show (femaleIdsForScope), and
  // several cached rating results bake that filter in.
  expireCacheTag(STATS_CACHE_TAG);
  expireCacheTag(PADEL_STATS_CACHE_TAG);
  return { success: true };
}

/** Shared by deletePlayerAction (web form) and DELETE /api/v1/players/[id] (mobile) - see docs/MOBILE_API.md. */
export async function deletePlayerCore(
  session: Awaited<ReturnType<typeof requireDomainsAdmin>>,
  id: string,
): Promise<ActionState> {
  // Read the name before deleting for the audit log - deleteMany below
  // returns only a row count, not the deleted row(s).
  const existing = await prisma.player.findUnique({ where: { id }, select: { name: true } });

  // A single conditional delete, atomic at the DB level: the "has no history"
  // check and the delete happen as one statement, so a match/entry created
  // between a separate check and delete can't slip through and get cascaded away.
  // Checks both tennis and padel relations - padelMatchAppearances/
  // padelTournamentEntries cascade-delete (not restrict), so omitting them
  // here would silently wipe a padel-only player's results.
  const { count } = await prisma.player.deleteMany({
    where: {
      id,
      matchAppearances: { none: {} },
      tournamentEntries: { none: {} },
      padelMatchAppearances: { none: {} },
      padelTournamentEntries: { none: {} },
    },
  });
  if (count === 0) {
    return {
      error: existing
        ? "Гравця не можна видалити — він має історію матчів чи турнірів. Це збереже цілісність результатів."
        : "Гравця не знайдено",
    };
  }

  after(() => logAudit(session.user, {
    action: "player.delete",
    entityType: "Player",
    entityId: id,
    summary: `Видалено гравця "${existing?.name ?? id}"`,
  }));

  revalidatePath("/admin/players");
  revalidatePath("/players");
  revalidatePath("/padel/players");
  return { success: true };
}

/** Shared by unlinkPlayerAction (web form) and POST /api/v1/players/[id]/unlink (mobile) - see docs/MOBILE_API.md. */
export async function unlinkPlayerCore(
  session: Awaited<ReturnType<typeof requireDomainsAdmin>>,
  id: string,
): Promise<ActionState> {
  // The player's email goes too when it's the linked account's own (as
  // linkPlayerCore copies it in): provisionSignIn re-links any unlinked player
  // whose email matches on that account's next sign-in, so "Відв'язати" didn't
  // stick - fixing a wrong link took a second edit to clear the email. A
  // different email the admin typed for the player stays.
  const current = await prisma.player.findUnique({
    where: { id },
    select: { email: true, user: { select: { email: true } } },
  });
  if (!current) {
    return { error: "Гравця не знайдено — можливо, його вже видалили" };
  }
  const accountEmail = current.user?.email?.toLowerCase();
  const clearEmail = accountEmail != null && current.email?.toLowerCase() === accountEmail;

  let player;
  try {
    player = await prisma.player.update({
      where: { id },
      data: { userId: null, ...(clearEmail ? { email: null } : {}) },
    });
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      return { error: "Гравця не знайдено — можливо, його вже видалили" };
    }
    throw error;
  }

  after(() => logAudit(session.user, {
    action: "player.unlink",
    entityType: "Player",
    entityId: id,
    summary: `Відв'язано акаунт від гравця "${player.name}"`,
  }));

  revalidatePath("/admin/players");
  revalidatePath("/players");
  revalidatePath("/padel/players");
  return { success: true };
}

/** Shared by linkPlayerAction (web form) and POST /api/v1/players/[id]/link (mobile) - see docs/MOBILE_API.md. */
export async function linkPlayerCore(
  session: Awaited<ReturnType<typeof requireDomainsAdmin>>,
  playerId: string,
  userId: string,
): Promise<ActionState> {
  const [player, user] = await Promise.all([
    prisma.player.findUnique({ where: { id: playerId }, select: { email: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
  ]);
  // The admin's user list could be stale (opened before the account was
  // deleted/unlinked elsewhere) - without this check, prisma.player.update
  // below would throw an unhandled P2003 instead of the same kind of
  // friendly error every sibling action returns for a bad reference.
  if (!user) {
    return { error: "Користувача не знайдено — можливо, обліковий запис видалили" };
  }

  let updated;
  try {
    updated = await prisma.player.update({
      where: { id: playerId },
      data: { userId, email: player?.email ?? user.email?.toLowerCase() },
    });
  } catch (error) {
    const target = uniqueConstraintTarget(error);
    if (target) {
      return {
        error: target.includes("email")
          ? "Email цього користувача вже належить іншому гравцю"
          : "Цей користувач уже прив'язаний до іншого гравця",
      };
    }
    if (isRecordNotFoundError(error)) {
      return { error: "Гравця не знайдено — можливо, його вже видалили" };
    }
    // Same-request race: the user was deleted between the check above and
    // this write.
    if (isForeignKeyError(error)) {
      return { error: "Користувача не знайдено — можливо, обліковий запис видалили" };
    }
    throw error;
  }

  after(() => logAudit(session.user, {
    action: "player.link",
    entityType: "Player",
    entityId: playerId,
    summary: `Прив'язано акаунт (${user?.email ?? userId}) до гравця "${updated.name}"`,
  }));

  revalidatePath("/admin/players");
  revalidatePath("/players");
  revalidatePath("/padel/players");
  return { success: true };
}