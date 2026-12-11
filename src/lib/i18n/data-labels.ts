import type { Locale } from "@/lib/i18n/locale";

/**
 * English for the Ukrainian labels that are data, not copy (docs/I18N.md):
 * playoff rounds and group names stored in Match.round / TournamentGroup.name
 * (compared by exact string, so they stay Ukrainian in the database - see
 * playoff-rounds.ts), team names like "Команда 1", and the standings section
 * titles tournament-standings.ts builds. Translated only for display; an
 * admin's own free-text label that matches nothing here is shown as typed.
 */
const EXACT: Record<string, string> = {
  Фінал: "Final",
  "1/2": "Semifinal",
  "1/4": "Quarterfinal",
  "1/8": "Round of 16",
  "Втішний півфінал": "Consolation semifinal",
  Півфінал: "Semifinal",
  Чвертьфінал: "Quarterfinal",
  Плейофф: "Playoff",
  "Плей-оф": "Playoff",
  "За групами": "By group",
  "Без групи": "No group",
  "Основна таблиця": "Main table",
  "Додаткові групи": "Additional groups",
  "За командами": "By team",
  "Без команди": "No team",
  "За сіяністю": "By seeding",
  "Gold (сіяні)": "Gold (seeded)",
  "Silver (несіяні)": "Silver (unseeded)",
  Сіяні: "Seeded",
  Несіяні: "Unseeded",
};

/** Cyrillic look-alikes an admin may have typed in "Група А". */
const LATIN_LOOKALIKE: Record<string, string> = { А: "A", В: "B", С: "C", Е: "E", Н: "H", К: "K", М: "M", О: "O", Р: "P", Т: "T", Х: "X" };

export function ordinalEn(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

const PATTERNS: [RegExp, (...groups: string[]) => string][] = [
  [/^За (\d+) місце$/u, (n) => `${ordinalEn(Number(n))} place match`],
  [/^За (\d+)\s*[-–—]\s*(\d+) місце$/u, (a, b) => `Places ${a}–${b}`],
  [/^Група за (\d+)\s*[-–—]\s*(\d+) місце$/u, (a, b) => `Group for places ${a}–${b}`],
  [/^Півфінал за (\d+)\s*[-–—]\s*(\d+)(?: місце)?$/u, (a, b) => `Semifinal for places ${a}–${b}`],
  [/^Група (\S+)$/u, (x) => `Group ${x.replace(/./gu, (c) => LATIN_LOOKALIKE[c] ?? c)}`],
  [/^(\d+) коло$/u, (n) => `Round ${n}`],
  [/^Команда (\d+)$/u, (n) => `Team ${n}`],
  [/^Пара (\d+)$/u, (n) => `Pair ${n}`],
];

export function translateLabel(label: string, locale: Locale): string {
  if (locale === "uk") return label;
  const trimmed = label.trim();
  const exact = EXACT[trimmed];
  if (exact) return exact;
  for (const [pattern, build] of PATTERNS) {
    const match = pattern.exec(trimmed);
    if (match) return build(...match.slice(1));
  }
  return label;
}
