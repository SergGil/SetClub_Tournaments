import { describe, expect, it } from "vitest";

import {
  hasEnPrefix,
  isLocalizablePath,
  localeFromPathname,
  localizePath,
  ogLocale,
  pick,
  stripLocale,
  translator,
} from "@/lib/i18n/locale";
import { localeAlternates } from "@/lib/i18n/seo";

describe("hasEnPrefix / stripLocale", () => {
  it.each([
    ["/en", true, "/"],
    ["/en/", true, "/"],
    ["/en/tournaments", true, "/tournaments"],
    ["/en/players/p1", true, "/players/p1"],
    ["/energy", false, "/energy"],
    ["/tournaments", false, "/tournaments"],
    ["/", false, "/"],
  ])("%s", (pathname, prefixed, stripped) => {
    expect(hasEnPrefix(pathname)).toBe(prefixed);
    expect(stripLocale(pathname)).toBe(stripped);
    expect(localeFromPathname(pathname)).toBe(prefixed ? "en" : "uk");
  });
});

describe("isLocalizablePath", () => {
  it.each(["/", "/tournaments", "/players/p1", "/administrator", "/apiary"])("%s has an English twin", (path) => {
    expect(isLocalizablePath(path)).toBe(true);
  });

  it.each(["/admin", "/admin/tournaments", "/api/v1/players", "/_next/static/x.js", "/index.md", "/llms.txt"])(
    "%s exists in one language only",
    (path) => {
      expect(isLocalizablePath(path)).toBe(false);
    },
  );
});

describe("localizePath", () => {
  it.each([
    ["/", "/en"],
    ["/tournaments", "/en/tournaments"],
    ["/tournaments?q=cup#list", "/en/tournaments?q=cup#list"],
    ["/?tab=news", "/en?tab=news"],
    ["/en/tournaments", "/en/tournaments"],
  ])("prefixes %s for English", (href, english) => {
    expect(localizePath(href, "en")).toBe(english);
  });

  it.each([
    ["/en", "/"],
    ["/en/tournaments?q=cup", "/tournaments?q=cup"],
    ["/tournaments", "/tournaments"],
  ])("unprefixes %s for Ukrainian", (href, ukrainian) => {
    expect(localizePath(href, "uk")).toBe(ukrainian);
  });

  it.each(["/admin/tournaments", "/api/share/player/p1", "https://example.com/x", "//cdn.example.com/x", "#top", "mailto:a@b.c", "tel:+380"])(
    "leaves %s alone",
    (href) => {
      expect(localizePath(href, "en")).toBe(href);
    },
  );
});

describe("translator / pick / ogLocale", () => {
  it("picks the side for the locale", () => {
    expect(translator("uk")("Турніри", "Tournaments")).toBe("Турніри");
    expect(translator("en")("Турніри", "Tournaments")).toBe("Tournaments");
    expect(pick({ uk: 1, en: 2 }, "en")).toBe(2);
    expect(ogLocale("uk")).toBe("uk_UA");
    expect(ogLocale("en")).toBe("en_GB");
  });
});

describe("localeAlternates", () => {
  const languages = { uk: "/tournaments", en: "/en/tournaments", "x-default": "/tournaments" };

  // Google wants every language version to list all of them, itself included.
  it("gives both versions the same language pair, each with its own canonical", () => {
    expect(localeAlternates("/tournaments", "uk")).toEqual({ canonical: "/tournaments", languages });
    expect(localeAlternates("/tournaments", "en")).toEqual({ canonical: "/en/tournaments", languages });
  });

  it("maps the homepage to /en", () => {
    expect(localeAlternates("/", "en")).toEqual({
      canonical: "/en",
      languages: { uk: "/", en: "/en", "x-default": "/" },
    });
  });
});
