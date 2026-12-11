// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TennisPricingForm } from "@/components/admin/tennis-pricing-form";
import type { updateTennisPricingAction } from "@/lib/actions/tennis-pricing";
import { DEFAULT_PRICING_INTRO, DEFAULT_PRICING_INTRO_EN, DEFAULT_TENNIS_PRICES, TENNIS_PRICE_KEYS } from "@/lib/tennis-pricing";

const { actionMock, toastSuccessMock } = vi.hoisted(() => ({
  actionMock: vi.fn<typeof updateTennisPricingAction>(),
  toastSuccessMock: vi.fn(),
}));
vi.mock("@/lib/actions/tennis-pricing", () => ({ updateTennisPricingAction: actionMock }));
vi.mock("sonner", () => ({ toast: { success: toastSuccessMock } }));

beforeEach(() => {
  vi.clearAllMocks();
  actionMock.mockResolvedValue({ success: true });
});

/** Nothing saved in English yet - the page shows the shipped English. */
const NOTHING_SAVED = {
  introEn: null,
  prices: Object.fromEntries(
    TENNIS_PRICE_KEYS.map((key) => [key, { labelEn: null, unitEn: null, descriptionEn: null }]),
  ) as Record<(typeof TENNIS_PRICE_KEYS)[number], { labelEn: null; unitEn: null; descriptionEn: null }>,
};

function courtFieldset() {
  return within(screen.getByRole("group", { name: "Оренда корту" }));
}

describe("TennisPricingForm", () => {
  it("prefills the intro and every position's fields", () => {
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} savedEn={NOTHING_SAVED} />);
    expect(screen.getByLabelText(/Текст під заголовком/)).toHaveValue(DEFAULT_PRICING_INTRO);
    for (const label of ["Оренда корту", "Прокат інвентаря", "Корзина м'ячів", "Тенісна пушка"]) {
      expect(screen.getByRole("group", { name: label })).toBeInTheDocument();
    }
    expect(courtFieldset().getByLabelText(/Ціна, ₴/)).toHaveValue(400);
    expect(courtFieldset().getByLabelText(/Підпис під ціною/)).toHaveValue("1 година");
  });

  it("submits the edited price under the field name the action reads, then confirms", async () => {
    const user = userEvent.setup();
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} savedEn={NOTHING_SAVED} />);

    const price = courtFieldset().getByLabelText(/Ціна, ₴/);
    await user.clear(price);
    await user.type(price, "450");
    await user.click(screen.getByRole("button", { name: "Зберегти ціни" }));

    await waitFor(() => expect(actionMock).toHaveBeenCalled());
    const formData = actionMock.mock.calls[0][1];
    expect(formData.get("prices.COURT_RENTAL.price")).toBe("450");
    expect(formData.get("prices.BALL_MACHINE.label")).toBe("Тенісна пушка");
    expect(formData.get("intro")).toBe(DEFAULT_PRICING_INTRO);
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Ціни збережено"));
  });

  // Saving the shipped English would pin it: a later Ukrainian rewrite would
  // then keep showing the old English on /en (docs/I18N.md).
  it("shows the shipped English as a placeholder, so saving doesn't store it", async () => {
    const user = userEvent.setup();
    render(
      <TennisPricingForm
        intro={DEFAULT_PRICING_INTRO}
        prices={DEFAULT_TENNIS_PRICES}
        savedEn={NOTHING_SAVED}
        englishFallback={{ introEn: DEFAULT_PRICING_INTRO_EN }}
      />,
    );
    const name = courtFieldset().getByLabelText("Name");
    expect(name).toHaveValue("");
    expect(name).toHaveAttribute("placeholder", "Court rental");
    expect(screen.getByLabelText("Intro")).toHaveAttribute("placeholder", DEFAULT_PRICING_INTRO_EN);

    await user.click(screen.getByRole("button", { name: "Зберегти ціни" }));
    await waitFor(() => expect(actionMock).toHaveBeenCalled());
    const formData = actionMock.mock.calls[0][1];
    expect(formData.get("prices.COURT_RENTAL.labelEn")).toBe("");
    expect(formData.get("introEn")).toBe("");
  });

  it("edits the English an admin saved", () => {
    const savedEn = { ...NOTHING_SAVED, introEn: "Our own intro" };
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} savedEn={savedEn} />);
    expect(screen.getByLabelText("Intro")).toHaveValue("Our own intro");
  });

  it("shows a server-side field error next to its own input", async () => {
    actionMock.mockResolvedValue({
      error: "Завелика ціна",
      fieldErrors: { "prices.COURT_RENTAL.price": "Завелика ціна" },
    });
    const user = userEvent.setup();
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} savedEn={NOTHING_SAVED} />);
    await user.click(screen.getByRole("button", { name: "Зберегти ціни" }));

    const price = await waitFor(() => courtFieldset().getByLabelText(/Ціна, ₴/));
    await waitFor(() => expect(price).toHaveAttribute("aria-invalid", "true"));
    expect(price).toHaveAccessibleDescription("Завелика ціна");
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });
});
