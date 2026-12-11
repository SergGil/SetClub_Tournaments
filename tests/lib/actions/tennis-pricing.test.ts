import { beforeEach, describe, expect, it, vi } from "vitest";

const session = { user: { id: "admin-1", name: "Admin", email: "admin@test.com", role: "ADMIN" } };

const { requireDomainAdminMock } = vi.hoisted(() => ({ requireDomainAdminMock: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireDomainAdmin: requireDomainAdminMock }));

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $transaction: vi.fn(),
    tennisPrice: { findMany: vi.fn(), upsert: vi.fn() },
    tennisPricingSettings: { findUnique: vi.fn(), upsert: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

const { deleteObjectMock } = vi.hoisted(() => ({ deleteObjectMock: vi.fn() }));
vi.mock("@/lib/r2", () => ({ deleteObject: deleteObjectMock, publicPhotoUrl: (key: string) => key }));

const { logAuditMock } = vi.hoisted(() => ({ logAuditMock: vi.fn() }));
vi.mock("@/lib/audit", () => ({ logAudit: logAuditMock }));

const { revalidatePathMock } = vi.hoisted(() => ({ revalidatePathMock: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/server", () => ({ after: vi.fn((task: () => unknown) => task()) }));

import { updateTennisPricingAction, updateTennisPricingImageAction } from "@/lib/actions/tennis-pricing";
import { TENNIS_PRICING_SETTINGS_ID } from "@/lib/queries/tennis-pricing";
import { DEFAULT_PRICING_INTRO, DEFAULT_PRICING_INTRO_EN, DEFAULT_TENNIS_PRICES, TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";
import { tennisPriceFieldName } from "@/lib/validation/tennis-pricing";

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

function expectPricingPathsRevalidated() {
  expect(revalidatePathMock).toHaveBeenCalledWith("/tennis/pricing");
  expect(revalidatePathMock).toHaveBeenCalledWith("/");
  expect(revalidatePathMock).toHaveBeenCalledWith("/admin/pricing");
}

beforeEach(() => {
  vi.clearAllMocks();
  requireDomainAdminMock.mockResolvedValue(session);
  prismaMock.tennisPrice.findMany.mockResolvedValue([]);
  prismaMock.tennisPricingSettings.findUnique.mockResolvedValue(null);
  // $transaction receives the already-built upsert calls; the mocks return
  // plain markers so the test can check what went in.
  prismaMock.tennisPrice.upsert.mockImplementation((args: unknown) => ({ tennisPrice: args }));
  prismaMock.tennisPricingSettings.upsert.mockImplementation((args: unknown) => ({ settings: args }));
  prismaMock.$transaction.mockResolvedValue([]);
  deleteObjectMock.mockResolvedValue(undefined);
});

describe("updateTennisPricingAction", () => {
  it("is for Tennis admins only - checked before anything is read or written", async () => {
    requireDomainAdminMock.mockRejectedValueOnce(new Error("Forbidden: admin access required"));
    await expect(updateTennisPricingAction({}, pricingForm())).rejects.toThrow(/Forbidden/);
    expect(requireDomainAdminMock).toHaveBeenCalledWith("TENNIS");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("returns field errors and writes nothing for an invalid price", async () => {
    const result = await updateTennisPricingAction({}, pricingForm({ "prices.BALL_BASKET.price": "0" }));
    expect(result.fieldErrors?.["prices.BALL_BASKET.price"]).toBe("Вкажіть ціну");
    expect(result.error).toBe("Вкажіть ціну");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("upserts all four positions and the intro in one transaction", async () => {
    const result = await updateTennisPricingAction(
      {},
      pricingForm({ intro: " Новий вступ ", "prices.COURT_RENTAL.price": "450" }),
    );
    expect(result).toEqual({ success: true });

    const [writes] = prismaMock.$transaction.mock.calls[0] as [unknown[]];
    expect(writes).toHaveLength(5);
    expect(prismaMock.tennisPrice.upsert).toHaveBeenCalledWith({
      where: { key: "COURT_RENTAL" },
      create: { key: "COURT_RENTAL", ...DEFAULT_TENNIS_PRICES.COURT_RENTAL, price: 450 },
      update: { ...DEFAULT_TENNIS_PRICES.COURT_RENTAL, price: 450 },
    });
    for (const key of TENNIS_PRICE_KEYS) {
      expect(prismaMock.tennisPrice.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key } }));
    }
    expect(prismaMock.tennisPricingSettings.upsert).toHaveBeenCalledWith({
      where: { id: TENNIS_PRICING_SETTINGS_ID },
      create: { id: TENNIS_PRICING_SETTINGS_ID, intro: "Новий вступ", introEn: DEFAULT_PRICING_INTRO_EN },
      update: { intro: "Новий вступ", introEn: DEFAULT_PRICING_INTRO_EN },
    });
    expectPricingPathsRevalidated();
  });

  it("names each changed price in the audit log, old -> new", async () => {
    prismaMock.tennisPrice.findMany.mockResolvedValue([
      { key: "BALL_BASKET", ...DEFAULT_TENNIS_PRICES.BALL_BASKET, price: 160 },
    ]);
    await updateTennisPricingAction(
      {},
      pricingForm({ "prices.COURT_RENTAL.price": "450", "prices.BALL_BASKET.price": "170" }),
    );
    expect(logAuditMock).toHaveBeenCalledWith(session.user, {
      action: "tennis.pricing.update",
      entityType: "TennisPricing",
      entityId: TENNIS_PRICING_SETTINGS_ID,
      summary: "Змінено ціни тенісу: Оренда корту: 400 ₴ → 450 ₴, Корзина м'ячів: 160 ₴ → 170 ₴",
    });
  });

  it("says so when only the texts changed", async () => {
    await updateTennisPricingAction({}, pricingForm({ "prices.BALL_MACHINE.description": "Новий опис пушки" }));
    expect(logAuditMock).toHaveBeenCalledWith(
      session.user,
      expect.objectContaining({ summary: "Оновлено тексти сторінки цін тенісу (ціни ті самі)" }),
    );
  });
});

describe("updateTennisPricingImageAction", () => {
  it("is for Tennis admins only", async () => {
    requireDomainAdminMock.mockRejectedValueOnce(new Error("Forbidden: admin access required"));
    await expect(updateTennisPricingImageAction({ mode: "hide" })).rejects.toThrow(/Forbidden/);
    expect(requireDomainAdminMock).toHaveBeenCalledWith("TENNIS");
    expect(prismaMock.tennisPricingSettings.upsert).not.toHaveBeenCalled();
  });

  it("refuses an upload key that didn't come from the price-image presign route", async () => {
    const result = await updateTennisPricingImageAction({ mode: "upload", key: "menu/other.webp" });
    expect(result.error).toBe("Некоректний ключ картинки");
    expect(prismaMock.tennisPricingSettings.upsert).not.toHaveBeenCalled();
  });

  it("saves an upload, creating the settings row with the default intro if there's none yet", async () => {
    const result = await updateTennisPricingImageAction({ mode: "upload", key: "tennis-pricing/new.webp" });
    expect(result).toEqual({ success: true });
    expect(prismaMock.tennisPricingSettings.upsert).toHaveBeenCalledWith({
      where: { id: TENNIS_PRICING_SETTINGS_ID },
      create: {
        id: TENNIS_PRICING_SETTINGS_ID,
        intro: DEFAULT_PRICING_INTRO,
        imageKey: "tennis-pricing/new.webp",
        imageHidden: false,
      },
      update: { imageKey: "tennis-pricing/new.webp", imageHidden: false },
    });
    expect(deleteObjectMock).not.toHaveBeenCalled();
    expect(logAuditMock).toHaveBeenCalledWith(
      session.user,
      expect.objectContaining({ action: "tennis.pricing.image", entityType: "TennisPricing" }),
    );
    expectPricingPathsRevalidated();
  });

  it("deletes the previous upload from R2 when a new one replaces it", async () => {
    prismaMock.tennisPricingSettings.findUnique.mockResolvedValue({ imageKey: "tennis-pricing/old.webp" });
    await updateTennisPricingImageAction({ mode: "upload", key: "tennis-pricing/new.webp" });
    expect(deleteObjectMock).toHaveBeenCalledWith("tennis-pricing/old.webp");
  });

  it.each([
    ["hide", { imageKey: null, imageHidden: true }],
    ["restore", { imageKey: null, imageHidden: false }],
  ] as const)("%s clears the upload and deletes it from R2", async (mode, data) => {
    prismaMock.tennisPricingSettings.findUnique.mockResolvedValue({ imageKey: "tennis-pricing/old.webp" });
    await updateTennisPricingImageAction({ mode });
    expect(prismaMock.tennisPricingSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: data }),
    );
    expect(deleteObjectMock).toHaveBeenCalledWith("tennis-pricing/old.webp");
  });

  it("still saves when deleting the old R2 object fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    prismaMock.tennisPricingSettings.findUnique.mockResolvedValue({ imageKey: "tennis-pricing/old.webp" });
    deleteObjectMock.mockRejectedValueOnce(new Error("R2 down"));
    expect(await updateTennisPricingImageAction({ mode: "hide" })).toEqual({ success: true });
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
    consoleError.mockRestore();
  });
});
