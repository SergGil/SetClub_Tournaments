"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { requireDomainAdmin } from "@/lib/permissions";
import { TENNIS_PRICING_SETTINGS_ID } from "@/lib/queries/tennis-pricing";
import { deleteObject } from "@/lib/r2";
import { DEFAULT_PRICING_INTRO, formatPrice, mergeTennisPrices, TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";
import {
  readTennisPricingForm,
  tennisPricingFormSchema,
  tennisPricingImageSchema,
} from "@/lib/validation/tennis-pricing";
import { fieldErrorsFromZod } from "@/lib/zod-errors";

// A "use server" module may only export async functions (anything else 500s
// in production even though tsc/build pass) - so the helpers below stay
// private, and ActionState is a type, which is erased.
export type ActionState = { error?: string; success?: boolean; fieldErrors?: Record<string, string> };

function revalidatePricingPaths() {
  revalidatePath("/admin/pricing");
  revalidatePath("/tennis/pricing");
  // The homepage FAQ quotes the court and equipment prices.
  revalidatePath("/");
}

/** Saves all four positions and the intro at once - the admin page is one form. */
export async function updateTennisPricingAction(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireDomainAdmin("TENNIS");

  const parsed = tennisPricingFormSchema.safeParse(readTennisPricingForm(formData));
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Некоректні дані",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const { intro, introEn, prices } = parsed.data;

  // Read before writing, only so the audit entry can say which prices moved.
  const before = mergeTennisPrices(await prisma.tennisPrice.findMany());

  await prisma.$transaction([
    ...TENNIS_PRICE_KEYS.map((key) =>
      prisma.tennisPrice.upsert({ where: { key }, create: { key, ...prices[key] }, update: prices[key] }),
    ),
    prisma.tennisPricingSettings.upsert({
      where: { id: TENNIS_PRICING_SETTINGS_ID },
      create: { id: TENNIS_PRICING_SETTINGS_ID, intro, introEn },
      update: { intro, introEn },
    }),
  ]);

  const priceChanges = TENNIS_PRICE_KEYS.filter((key) => before[key].price !== prices[key].price).map(
    (key) => `${prices[key].label}: ${formatPrice(before[key].price)} → ${formatPrice(prices[key].price)}`,
  );
  after(() =>
    logAudit(session.user, {
      action: "tennis.pricing.update",
      entityType: "TennisPricing",
      entityId: TENNIS_PRICING_SETTINGS_ID,
      summary:
        priceChanges.length > 0
          ? `Змінено ціни тенісу: ${priceChanges.join(", ")}`
          : "Оновлено тексти сторінки цін тенісу (ціни ті самі)",
    }),
  );

  revalidatePricingPaths();
  return { success: true };
}

const IMAGE_AUDIT_SUMMARY = {
  upload: "Завантажено нову картинку-прайс на сторінку цін тенісу",
  hide: "Картинку-прайс прибрано зі сторінки цін тенісу",
  restore: "На сторінку цін тенісу повернуто стандартну картинку-прайс",
} as const;

/**
 * Called by the image card right after the browser PUT a new file to R2
 * (mode "upload"), or by its "hide"/"restore" buttons. A replaced or removed
 * upload is deleted from R2 best-effort, like a menu item's old photo.
 */
export async function updateTennisPricingImageAction(input: unknown): Promise<ActionState> {
  const session = await requireDomainAdmin("TENNIS");

  const parsed = tennisPricingImageSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Некоректні дані" };
  }
  const change = parsed.data;
  const data =
    change.mode === "upload"
      ? { imageKey: change.key, imageHidden: false }
      : { imageKey: null, imageHidden: change.mode === "hide" };

  const existing = await prisma.tennisPricingSettings.findUnique({
    where: { id: TENNIS_PRICING_SETTINGS_ID },
    select: { imageKey: true },
  });
  await prisma.tennisPricingSettings.upsert({
    where: { id: TENNIS_PRICING_SETTINGS_ID },
    create: { id: TENNIS_PRICING_SETTINGS_ID, intro: DEFAULT_PRICING_INTRO, ...data },
    update: data,
  });

  const oldKey = existing?.imageKey;
  if (oldKey && oldKey !== data.imageKey) {
    deleteObject(oldKey).catch((error) =>
      console.error("Failed to delete old R2 object for the tennis price image", oldKey, error),
    );
  }

  after(() =>
    logAudit(session.user, {
      action: "tennis.pricing.image",
      entityType: "TennisPricing",
      entityId: TENNIS_PRICING_SETTINGS_ID,
      summary: IMAGE_AUDIT_SUMMARY[change.mode],
    }),
  );

  revalidatePricingPaths();
  return { success: true };
}
