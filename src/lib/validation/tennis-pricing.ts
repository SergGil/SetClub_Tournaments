import { z } from "zod";

import { TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";
import type { TennisPriceKey } from "@/lib/tennis-pricing";
import { englishText } from "@/lib/validation/english";

/** Character limits, shared with the admin form's counters. */
export const TENNIS_PRICING_LIMITS = {
  intro: 300,
  label: 40,
  unit: 60,
  description: 200,
  price: 100_000,
} as const;

const priceItemSchema = z.object({
  label: z.string().trim().min(1, "Вкажіть назву").max(TENNIS_PRICING_LIMITS.label),
  // Empty input coerces to 0, caught by min(1) with a message that fits it.
  price: z.coerce
    .number({ error: "Ціна — це число гривень" })
    .int("Ціна — ціле число гривень, без копійок")
    .min(1, "Вкажіть ціну")
    .max(TENNIS_PRICING_LIMITS.price, "Завелика ціна"),
  unit: z.string().trim().min(1, "Вкажіть, за що ціна, наприклад «1 година»").max(TENNIS_PRICING_LIMITS.unit),
  description: z.string().trim().min(1, "Вкажіть опис").max(TENNIS_PRICING_LIMITS.description),
  labelEn: englishText(TENNIS_PRICING_LIMITS.label),
  unitEn: englishText(TENNIS_PRICING_LIMITS.unit),
  descriptionEn: englishText(TENNIS_PRICING_LIMITS.description),
});

export const tennisPricingFormSchema = z.object({
  intro: z.string().trim().min(1, "Вкажіть вступний текст").max(TENNIS_PRICING_LIMITS.intro),
  introEn: englishText(TENNIS_PRICING_LIMITS.intro),
  prices: z.object({
    COURT_RENTAL: priceItemSchema,
    EQUIPMENT_RENTAL: priceItemSchema,
    BALL_BASKET: priceItemSchema,
    BALL_MACHINE: priceItemSchema,
  }),
});

export type TennisPricingFormInput = z.infer<typeof tennisPricingFormSchema>;

/**
 * Form field name for one position's field - "prices.COURT_RENTAL.price".
 * The same dot path fieldErrorsFromZod produces, so an error lands on its input.
 */
export function tennisPriceFieldName(key: TennisPriceKey, field: keyof z.infer<typeof priceItemSchema>): string {
  return `prices.${key}.${field}`;
}

/** FormData -> the nested shape tennisPricingFormSchema parses. */
export function readTennisPricingForm(formData: FormData) {
  const field = (name: string) => formData.get(name) ?? undefined;
  return {
    intro: field("intro"),
    introEn: field("introEn"),
    prices: Object.fromEntries(
      TENNIS_PRICE_KEYS.map((key) => [
        key,
        {
          label: field(tennisPriceFieldName(key, "label")),
          price: field(tennisPriceFieldName(key, "price")),
          unit: field(tennisPriceFieldName(key, "unit")),
          description: field(tennisPriceFieldName(key, "description")),
          labelEn: field(tennisPriceFieldName(key, "labelEn")),
          unitEn: field(tennisPriceFieldName(key, "unitEn")),
          descriptionEn: field(tennisPriceFieldName(key, "descriptionEn")),
        },
      ]),
    ),
  };
}

/**
 * The three things the image card can do. `upload` carries the R2 key the
 * browser just PUT to (presigned by /api/tennis-pricing/image-presign, hence
 * the prefix check); `hide` and `restore` carry nothing.
 */
export const tennisPricingImageSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("upload"),
    key: z
      .string()
      .trim()
      .refine((key) => key.startsWith("tennis-pricing/"), "Некоректний ключ картинки"),
  }),
  z.object({ mode: z.literal("hide") }),
  z.object({ mode: z.literal("restore") }),
]);

export type TennisPricingImageInput = z.infer<typeof tennisPricingImageSchema>;
