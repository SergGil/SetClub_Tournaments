import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SECTION_SEO } from "@/lib/section-seo";

const APP_DIR = path.resolve(__dirname, "../../src/app");

/** Not public content: /admin is behind auth (and robots.txt), /login has nothing worth a search result. */
const SKIPPED_ROUTES = ["/admin", "/login"];

function findPages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findPages(full);
    return entry.name === "page.tsx" ? [full] : [];
  });
}

/** `src/app/players/[id]/page.tsx` -> "/players/${id}", the same template its metadata writes. */
function routeOf(file: string): string {
  const segments = path
    .relative(APP_DIR, path.dirname(file))
    .split(path.sep)
    .filter((segment) => segment !== "" && !/^\(.*\)$/.test(segment))
    .map((segment) => segment.replace(/^\[(\w+)\]$/, "$${$1}"));
  return `/${segments.join("/")}`;
}

const pages = findPages(APP_DIR)
  .map((file) => ({ route: routeOf(file), source: readFileSync(file, "utf8") }))
  .filter(({ route }) => !SKIPPED_ROUTES.some((skipped) => route === skipped || route.startsWith(`${skipped}/`)));

/**
 * Every public page names its own canonical URL, without the query string.
 * Its links add ?result=, ?hub=, ?format=, ?show= and other filters, and
 * without a canonical Google files each variant as "Duplicate without
 * user-selected canonical" in Search Console (docs/SEO.md, "Search Console:
 * індексування"). Not set in the root layout: there it would point every
 * page at "/".
 */
describe("canonical URL on every public page", () => {
  it("finds the pages", () => {
    expect(pages.length).toBeGreaterThan(20);
  });

  // localeAlternates (src/lib/i18n/seo.ts) sets the canonical for the page's
  // own language plus the uk / en / x-default hreflang set (docs/I18N.md).
  it.each(pages)("$route", ({ route, source }) => {
    const sectionKey = source.match(/sectionPageMetadata\(\s*\{?\s*(?:\.\.\.)?sectionSeo\("(\w+)"/)?.[1];
    if (sectionKey) {
      expect(SECTION_SEO[sectionKey as keyof typeof SECTION_SEO].path).toBe(route);
      return;
    }
    const quote = route.includes("${") ? "`" : '"';
    expect(source).toContain(`localeAlternates(${quote}${route}${quote}, locale)`);
  });
});
