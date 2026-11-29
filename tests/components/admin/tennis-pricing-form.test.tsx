// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TennisPricingForm } from "@/components/admin/tennis-pricing-form";
import type { updateTennisPricingAction } from "@/lib/actions/tennis-pricing";
import { DEFAULT_PRICING_INTRO, DEFAULT_TENNIS_PRICES } from "@/lib/tennis-pricing";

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

function courtFieldset() {
  return within(screen.getByRole("group", { name: "Оренда корту" }));
}

describe("TennisPricingForm", () => {
  it("prefills the intro and every position's fields", () => {
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} />);
    expect(screen.getByLabelText(/Текст під заголовком/)).toHaveValue(DEFAULT_PRICING_INTRO);
    for (const label of ["Оренда корту", "Прокат інвентаря", "Корзина м'ячів", "Тенісна пушка"]) {
      expect(screen.getByRole("group", { name: label })).toBeInTheDocument();
    }
    expect(courtFieldset().getByLabelText(/Ціна, ₴/)).toHaveValue(400);
    expect(courtFieldset().getByLabelText(/Підпис під ціною/)).toHaveValue("1 година");
  });

  it("submits the edited price under the field name the action reads, then confirms", async () => {
    const user = userEvent.setup();
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} />);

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

  it("shows a server-side field error next to its own input", async () => {
    actionMock.mockResolvedValue({
      error: "Завелика ціна",
      fieldErrors: { "prices.COURT_RENTAL.price": "Завелика ціна" },
    });
    const user = userEvent.setup();
    render(<TennisPricingForm intro={DEFAULT_PRICING_INTRO} prices={DEFAULT_TENNIS_PRICES} />);
    await user.click(screen.getByRole("button", { name: "Зберегти ціни" }));

    const price = await waitFor(() => courtFieldset().getByLabelText(/Ціна, ₴/));
    await waitFor(() => expect(price).toHaveAttribute("aria-invalid", "true"));
    expect(price).toHaveAccessibleDescription("Завелика ціна");
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });
});
