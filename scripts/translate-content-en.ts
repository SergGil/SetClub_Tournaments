/**
 * One-off: fills the English twin columns (titleEn, nameEn… - docs/I18N.md,
 * "Контент з бази") for the content that existed when the English version
 * launched: news posts, the café menu, the café hero, the homepage panels and
 * tournament names. The translations live in scripts/content-en.json.
 *
 *   npx jiti scripts/translate-content-en.ts           # dry run: prints what it would write
 *   npx jiti scripts/translate-content-en.ts --apply   # writes
 *
 * Reads DATABASE_URL from .env (which points at the production Neon DB). The
 * dry run reads only the Ukrainian columns, so it also works before the
 * migration (20261211120000_add_english_content) is applied; --apply needs it.
 *
 * Each translation carries a hash of the Ukrainian text it was made from, and
 * --apply writes a field only when (a) the Ukrainian text still has that hash
 * - an admin who rewrote a post since gets no stale translation - and (b) the
 * English column is still empty, so English an admin typed in the form is
 * never overwritten. Re-running is therefore safe.
 *
 * Relative imports only: this runs outside Next, without the "@/" alias.
 */
import "dotenv/config";

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { PrismaNeon } from "@prisma/adapter-neon";

import { PrismaClient } from "../src/generated/prisma/client";

type Translation = { sourceSha: string; value: string };
type Entry = { where: Record<string, string>; fields: Record<string, Translation> };
type Model = "newsPost" | "menuSection" | "menuItem" | "coffeePageSettings" | "homePanelSettings" | "tournament";

const apply = process.argv.includes("--apply");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");
// errorFormat "minimal": Prisma's default pretty error crashes under jiti (see backfill-pre-match-win-prob.ts).
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString }), errorFormat: "minimal" });

const translations = JSON.parse(readFileSync(path.join(__dirname, "content-en.json"), "utf8")) as Record<Model, Entry[]>;

/** The six models share findUnique/update by a unique key; the field names come from the JSON. */
type Delegate = {
  findUnique(args: { where: Record<string, string>; select: Record<string, true> }): Promise<Record<string, string | null> | null>;
  update(args: { where: Record<string, string>; data: Record<string, string> }): Promise<unknown>;
};

function delegate(model: Model): Delegate {
  return prisma[model] as unknown as Delegate;
}

function sha(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
}

/** "titleEn" -> "title". */
function sourceField(englishField: string): string {
  return englishField.replace(/En$/, "");
}

async function main() {
  const totals = { write: 0, changed: 0, filled: 0, missing: 0 };

  for (const [model, entries] of Object.entries(translations) as [Model, Entry[]][]) {
    for (const { where, fields } of entries) {
      const englishFields = Object.keys(fields);
      const select: Record<string, true> = {};
      for (const field of englishFields) {
        select[sourceField(field)] = true;
        if (apply) select[field] = true;
      }
      const row = await delegate(model).findUnique({ where, select });
      const label = `${model} ${Object.values(where).join("")}`;
      if (!row) {
        console.log(`${label}: row is gone, skipped`);
        totals.missing += englishFields.length;
        continue;
      }

      const data: Record<string, string> = {};
      for (const field of englishFields) {
        const source = row[sourceField(field)];
        if (source == null || sha(source) !== fields[field].sourceSha) {
          console.log(`${label}.${field}: Ukrainian text changed since the translation, skipped`);
          totals.changed++;
        } else if (apply && row[field]?.trim()) {
          console.log(`${label}.${field}: already has English, kept`);
          totals.filled++;
        } else {
          data[field] = fields[field].value;
        }
      }
      if (Object.keys(data).length === 0) continue;

      totals.write += Object.keys(data).length;
      const preview = Object.entries(data)
        .map(([field, value]) => `${field}=${JSON.stringify(value.length > 60 ? `${value.slice(0, 57)}...` : value)}`)
        .join(", ");
      console.log(`${apply ? "write" : "would write"} ${label}: ${preview}`);
      if (apply) await delegate(model).update({ where, data });
    }
  }

  console.log(
    `\n${apply ? "Wrote" : "Would write"} ${totals.write} fields; skipped ${totals.changed} (Ukrainian changed), ` +
      `${totals.filled} (English already there), ${totals.missing} (row deleted).`,
  );
  if (!apply) console.log("Dry run - nothing written. Re-run with --apply to write.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  // oxlint-disable-next-line typescript/no-misused-promises -- Promise#finally does await a returned promise, so the disconnect is awaited
  .finally(() => prisma.$disconnect());
