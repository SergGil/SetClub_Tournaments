import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../../../src");

/** The admin panel is Ukrainian-only (docs/I18N.md) - its links never need the /en prefix. */
const ADMIN_DIRS = [path.join(SRC, "app", "admin"), path.join(SRC, "components", "admin")];

/** Where the plain Next.js versions are allowed: the wrappers themselves. */
const WRAPPERS = [path.join(SRC, "components", "localized-link.tsx"), path.join(SRC, "lib", "i18n", "client.tsx")];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const publicFiles = sourceFiles(SRC).filter(
  (file) => !WRAPPERS.includes(file) && !ADMIN_DIRS.some((dir) => file.startsWith(dir + path.sep)),
);

// A plain next/link (or usePathname) on a public page would quietly drop an
// English visitor back into Ukrainian - src/components/localized-link.tsx and
// useRoutePathname (src/lib/i18n/client.tsx) keep them on /en.
describe("public pages stay in the visitor's language", () => {
  it("found the public source files", () => {
    expect(publicFiles.length).toBeGreaterThan(50);
  });

  it("links through @/components/localized-link, not next/link", () => {
    const offenders = publicFiles.filter((file) => /from\s+["']next\/link["']/.test(readFileSync(file, "utf8")));
    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });

  it("reads the route with useRoutePathname, not usePathname", () => {
    const offenders = publicFiles.filter((file) => /\busePathname\b/.test(readFileSync(file, "utf8")));
    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });
});
