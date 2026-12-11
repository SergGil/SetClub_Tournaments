import { describe, expect, it } from "vitest";

import { DEFAULT_PRICING_INTRO, DEFAULT_PRICING_INTRO_EN, DEFAULT_TENNIS_PRICES, TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";
import {
  readTennisPricingForm,
  tennisPriceFieldName,
  tennisPricingFormSchema,
  tennisPricingImageSchema,
} from "@/lib/validation/tennis-pricing";
import { fieldErrorsFromZod } from "@/lib/zod-errors";

/** A form exactly as the admin page submits it, with the shipped values and any overrides. */
function pricingForm(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("intro", DEFAULT_PRICING_INTRO);
  data.set("introEn", DEFAULT_PRICING_INTRO_EN);
  for (const key of TENNIS_PRICE_KEYS) {
    const item = DEFAULT_TENNIS_PRICES[key];
    data.set(tennisPriceFieldName(key, "label"), item.label);
    data.set(tennisPriceFieldName(key, "price"), String(item.price));
    data.set(tennisPriceFieldName(key, "unit"), item.unit);
    data.set(tennisPriceFieldName(key, "description"), item.description);
    data.set(tennisPriceFieldName(key, "labelEn"), item.labelEn ?? "");
    data.set(tennisPriceFieldName(key, "unitEn"), item.unitEn ?? "");
    data.set(tennisPriceFieldName(key, "descriptionEn"), item.descriptionEn ?? "");
  }
  for (const [name, value] of Object.entries(overrides)) data.set(name, value);
  return data;
}

function parse(form: FormData) {
  return tennisPricingFormSchema.safeParse(readTennisPricingForm(form));
}

describe("tennisPricingFormSchema", () => {
  it("accepts the shipped price list, turning prices into numbers", () => {
    const result = parse(pricingForm({ "prices.COURT_RENTAL.price": " 450 " }));
    expect(result.success).toBe(true);
    expect(result.data?.prices.COURT_RENTAL.price).toBe(450);
    expect(result.data?.prices.BALL_MACHINE).toEqual(DEFAULT_TENNIS_PRICES.BALL_MACHINE);
  });

  // English fields (docs/I18N.md): a missing field keeps what's stored, an
  // emptied one clears it, so the page falls back to the Ukrainian text.
  it("keeps the English texts, clearing an emptied one and leaving a missing one alone", () => {
    const form = pricingForm({ "prices.BALL_BASKET.labelEn": "  ", introEn: " New intro " });
    form.delete("prices.BALL_MACHINE.unitEn");
    const result = parse(form);
    expect(result.data?.introEn).toBe("New intro");
    expect(result.data?.prices.COURT_RENTAL.labelEn).toBe("Court rental");
    expect(result.data?.prices.BALL_BASKET.labelEn).toBeNull();
    expect(result.data?.prices.BALL_MACHINE.unitEn).toBeUndefined();
  });

  it("trims the texts", () => {
    const result = parse(pricingForm({ intro: "  Новий вступ  ", "prices.BALL_BASKET.label": " Кошик " }));
    expect(result.data?.intro).toBe("Новий вступ");
    expect(result.data?.prices.BALL_BASKET.label).toBe("Кошик");
  });

  // The error keys are the input names, so the form shows each next to its field.
  it.each([
    ["prices.COURT_RENTAL.price", "", "Вкажіть ціну"],
    ["prices.COURT_RENTAL.price", "0", "Вкажіть ціну"],
    ["prices.COURT_RENTAL.price", "abc", "Ціна — це число гривень"],
    ["prices.COURT_RENTAL.price", "399.5", "Ціна — ціле число гривень, без копійок"],
    ["prices.EQUIPMENT_RENTAL.label", "  ", "Вкажіть назву"],
    ["prices.BALL_BASKET.unit", "", "Вкажіть, за що ціна, наприклад «1 година»"],
    ["prices.BALL_MACHINE.description", "", "Вкажіть опис"],
    ["intro", "", "Вкажіть вступний текст"],
  ])("rejects %s = %j with an error on that field", (name, value, message) => {
    const result = parse(pricingForm({ [name]: value }));
    expect(result.success).toBe(false);
    if (result.error) expect(fieldErrorsFromZod(result.error)[name]).toBe(message);
  });

  it("rejects a form missing a whole position", () => {
    const form = pricingForm();
    form.delete("prices.BALL_MACHINE.price");
    expect(parse(form).success).toBe(false);
  });
});

describe("tennisPricingImageSchema", () => {
  it("accepts an upload under the tennis-pricing/ prefix", () => {
    expect(tennisPricingImageSchema.safeParse({ mode: "upload", key: "tennis-pricing/abc-price.webp" }).success).toBe(true);
  });

  it("rejects an upload key from anywhere else in the bucket", () => {
    const result = tennisPricingImageSchema.safeParse({ mode: "upload", key: "menu/someone-elses.webp" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Некоректний ключ картинки");
  });

  it("accepts hide and restore without a key, and nothing else", () => {
    expect(tennisPricingImageSchema.safeParse({ mode: "hide" }).success).toBe(true);
    expect(tennisPricingImageSchema.safeParse({ mode: "restore" }).success).toBe(true);
    expect(tennisPricingImageSchema.safeParse({ mode: "delete-everything" }).success).toBe(false);
    expect(tennisPricingImageSchema.safeParse(null).success).toBe(false);
  });
});
