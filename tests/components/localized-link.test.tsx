// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Link from "@/components/localized-link";
import { I18nProvider } from "@/lib/i18n/client";

function renderIn(locale: "uk" | "en", href: string) {
  cleanup();
  render(
    <I18nProvider locale={locale}>
      <Link href={href}>link</Link>
    </I18nProvider>,
  );
  return screen.getByRole("link", { name: "link" });
}

describe("LocalizedLink", () => {
  it("keeps an English visitor under /en", () => {
    expect(renderIn("en", "/tournaments?q=cup")).toHaveAttribute("href", "/en/tournaments?q=cup");
    expect(renderIn("en", "/")).toHaveAttribute("href", "/en");
  });

  it("leaves Ukrainian links as they are", () => {
    expect(renderIn("uk", "/tournaments")).toHaveAttribute("href", "/tournaments");
  });

  it("points at the one-language admin panel without a prefix", () => {
    expect(renderIn("en", "/admin/tournaments/t1")).toHaveAttribute("href", "/admin/tournaments/t1");
  });
});
