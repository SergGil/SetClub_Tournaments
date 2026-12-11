// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageSwitch } from "@/components/language-switch";
import { I18nProvider } from "@/lib/i18n/client";

const { usePathnameMock } = vi.hoisted(() => ({ usePathnameMock: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: usePathnameMock, useRouter: () => ({}) }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("LanguageSwitch", () => {
  it("offers English on a Ukrainian page, for the same page", () => {
    usePathnameMock.mockReturnValue("/tournaments/t1");
    render(<LanguageSwitch />);
    const link = screen.getByRole("link", { name: "English" });
    expect(link).toHaveTextContent("EN");
    expect(link).toHaveAttribute("href", "/en/tournaments/t1");
    expect(link).toHaveAttribute("hreflang", "en");
  });

  // The browser keeps the /en URL; useRoutePathname strips it.
  it("offers Ukrainian on an English page, for the same page", () => {
    usePathnameMock.mockReturnValue("/en/tournaments/t1");
    render(
      <I18nProvider locale="en">
        <LanguageSwitch />
      </I18nProvider>,
    );
    const link = screen.getByRole("link", { name: "Українська" });
    expect(link).toHaveTextContent("УКР");
    expect(link).toHaveAttribute("href", "/tournaments/t1");
  });

  it("maps the English homepage to /", () => {
    usePathnameMock.mockReturnValue("/en");
    render(
      <I18nProvider locale="en">
        <LanguageSwitch />
      </I18nProvider>,
    );
    expect(screen.getByRole("link", { name: "Українська" })).toHaveAttribute("href", "/");
  });

  it("isn't shown in the Ukrainian-only admin panel", () => {
    usePathnameMock.mockReturnValue("/admin/tournaments");
    const { container } = render(<LanguageSwitch />);
    expect(container).toBeEmptyDOMElement();
  });
});
