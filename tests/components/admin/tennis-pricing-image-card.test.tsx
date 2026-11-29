// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TennisPricingImageCard } from "@/components/admin/tennis-pricing-image-card";
import type { updateTennisPricingImageAction } from "@/lib/actions/tennis-pricing";

const { actionMock, toastSuccessMock } = vi.hoisted(() => ({
  actionMock: vi.fn<typeof updateTennisPricingImageAction>(),
  toastSuccessMock: vi.fn(),
}));
vi.mock("@/lib/actions/tennis-pricing", () => ({ updateTennisPricingImageAction: actionMock }));
vi.mock("sonner", () => ({ toast: { success: toastSuccessMock } }));
// Compression is a pure size optimization (lib/image-compress.ts) - pass the file through.
vi.mock("@/lib/image-compress", () => ({ compressPhotoFile: (file: File) => Promise.resolve(file) }));

const DEFAULT_IMAGE = { kind: "default", url: "/pricing/prices.jpg" } as const;
const CUSTOM_IMAGE = {
  kind: "custom",
  url: "https://photos.example.test/tennis-pricing/a.webp",
  key: "tennis-pricing/a.webp",
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  actionMock.mockResolvedValue({ success: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TennisPricingImageCard", () => {
  it("offers upload and hide for the bundled image, but not restore", () => {
    render(<TennisPricingImageCard image={DEFAULT_IMAGE} />);
    expect(screen.getByAltText("Поточна картинка-прайс")).toHaveAttribute("src", "/pricing/prices.jpg");
    expect(screen.getByRole("button", { name: /Завантажити нову/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Прибрати зі сторінки/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Повернути стандартну/ })).not.toBeInTheDocument();
  });

  it("offers restore but not hide once the image is hidden", () => {
    render(<TennisPricingImageCard image={{ kind: "hidden" }} />);
    expect(screen.getByText("Картинку прибрано")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Прибрати зі сторінки/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Повернути стандартну/ })).toBeInTheDocument();
  });

  it("hides the bundled image straight away - nothing uploaded is lost", async () => {
    const user = userEvent.setup();
    render(<TennisPricingImageCard image={DEFAULT_IMAGE} />);
    await user.click(screen.getByRole("button", { name: /Прибрати зі сторінки/ }));
    await waitFor(() => expect(actionMock).toHaveBeenCalledWith({ mode: "hide" }));
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Картинку прибрано зі сторінки"));
  });

  it("asks before throwing away an uploaded image, and does nothing on cancel", async () => {
    const user = userEvent.setup();
    render(<TennisPricingImageCard image={CUSTOM_IMAGE} />);

    await user.click(screen.getByRole("button", { name: /Повернути стандартну/ }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Завантажену картинку буде видалено");
    await user.click(screen.getByRole("button", { name: "Скасувати" }));
    expect(actionMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Повернути стандартну/ }));
    await user.click(await screen.findByRole("button", { name: "Повернути" }));
    await waitFor(() => expect(actionMock).toHaveBeenCalledWith({ mode: "restore" }));
  });

  it("uploads a picked file through the presign route, then saves its key", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ uploadUrl: "https://r2.example.test/put", key: "tennis-pricing/new-price.png" }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<TennisPricingImageCard image={DEFAULT_IMAGE} />);

    const file = new File(["png"], "price.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Файл нової картинки-прайсу"), file);

    await waitFor(() =>
      expect(actionMock).toHaveBeenCalledWith({ mode: "upload", key: "tennis-pricing/new-price.png" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/tennis-pricing/image-presign", expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(2, "https://r2.example.test/put", expect.objectContaining({ method: "PUT" }));
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Нову картинку збережено"));
  });

  it("rejects an unsupported file type before uploading anything", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup({ applyAccept: false });
    render(<TennisPricingImageCard image={DEFAULT_IMAGE} />);

    await user.upload(
      screen.getByLabelText("Файл нової картинки-прайсу"),
      new File(["gif"], "price.gif", { type: "image/gif" }),
    );
    expect(await screen.findByText("Непідтримуваний формат файлу")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(actionMock).not.toHaveBeenCalled();
  });

  it("shows the action's error instead of a success toast", async () => {
    actionMock.mockResolvedValue({ error: "Некоректні дані" });
    const user = userEvent.setup();
    render(<TennisPricingImageCard image={DEFAULT_IMAGE} />);
    await user.click(screen.getByRole("button", { name: /Прибрати зі сторінки/ }));
    expect(await screen.findByText("Некоректні дані")).toBeInTheDocument();
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });
});
