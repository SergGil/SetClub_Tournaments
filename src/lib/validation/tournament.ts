import { z } from "zod";

import type { Locale } from "@/lib/i18n/locale";
import { englishText } from "@/lib/validation/english";

export const tournamentFormatValues = ["SINGLES", "DOUBLES", "MIXED"] as const;
export const tournamentStatusValues = ["UPCOMING", "ONGOING", "COMPLETED"] as const;
export const courtSurfaceValues = ["CLAY", "GRASS", "HARD"] as const;

export type TournamentFormat = (typeof tournamentFormatValues)[number];
export type TournamentStatus = (typeof tournamentStatusValues)[number];
export type CourtSurface = (typeof courtSurfaceValues)[number];

export const tournamentFormSchema = z
  .object({
    name: z.string().trim().min(1, "Вкажіть назву турніру").max(150),
    description: z
      .union([z.literal(""), z.string().trim().max(2000)])
      .optional()
      .transform((value) => value || null),
    nameEn: englishText(150),
    descriptionEn: englishText(2000),
    format: z.enum(tournamentFormatValues),
    status: z.enum(tournamentStatusValues),
    surface: z.enum(courtSurfaceValues),
    // Accepts a plain boolean (mobile API JSON body) or "true"/"false" (the
    // web form's hidden input mirroring a controlled checkbox - see
    // TournamentForm; a native checkbox input is omitted from FormData
    // entirely when unchecked, hence the hidden-input workaround). `.nullish()`
    // (not just `.optional()`) because `FormData.get()` of a missing key
    // returns `null`, not `undefined` - left `undefined` when absent (not
    // defaulted to false): the column's own default applies on create, and an update from a
    // client that doesn't send this field (the mobile app) leaves an existing women's-only
    // tournament as it is instead of silently resetting it to a general one.
    isWomensOnly: z
      .union([z.boolean(), z.enum(["true", "false"])])
      .nullish()
      .transform((value) => (value == null ? undefined : typeof value === "boolean" ? value : value === "true")),
    startDate: z.string().min(1, "Вкажіть дату початку"),
    endDate: z.string().min(1, "Вкажіть дату завершення"),
  })
  .refine((data) => new Date(data.endDate) >= new Date(data.startDate), {
    message: "Дата завершення не може бути раніше дати початку",
    path: ["endDate"],
  });

export type TournamentFormInput = z.infer<typeof tournamentFormSchema>;

export const TOURNAMENT_FORMAT_LABEL: Record<(typeof tournamentFormatValues)[number], string> = {
  SINGLES: "Одиночний (1×1)",
  DOUBLES: "Парний (2×2)",
  MIXED: "Змішаний",
};

export const TOURNAMENT_STATUS_LABEL: Record<(typeof tournamentStatusValues)[number], string> = {
  UPCOMING: "Заплановано",
  ONGOING: "Триває",
  COMPLETED: "Завершено",
};

/** The labels above for the English version of the public pages (docs/I18N.md); the admin panel stays Ukrainian. */
const TOURNAMENT_FORMAT_LABEL_EN: typeof TOURNAMENT_FORMAT_LABEL = {
  SINGLES: "Singles (1×1)",
  DOUBLES: "Doubles (2×2)",
  MIXED: "Mixed",
};
const TOURNAMENT_STATUS_LABEL_EN: typeof TOURNAMENT_STATUS_LABEL = {
  UPCOMING: "Upcoming",
  ONGOING: "In progress",
  COMPLETED: "Completed",
};

export function tournamentFormatLabel(format: (typeof tournamentFormatValues)[number], locale: Locale): string {
  return (locale === "en" ? TOURNAMENT_FORMAT_LABEL_EN : TOURNAMENT_FORMAT_LABEL)[format];
}

export function tournamentStatusLabel(status: (typeof tournamentStatusValues)[number], locale: Locale): string {
  return (locale === "en" ? TOURNAMENT_STATUS_LABEL_EN : TOURNAMENT_STATUS_LABEL)[status];
}

export const TOURNAMENT_STATUS_VARIANT: Record<
  (typeof tournamentStatusValues)[number],
  "info" | "warning" | "secondary"
> = {
  UPCOMING: "info",
  ONGOING: "warning",
  COMPLETED: "secondary",
};

export const COURT_SURFACE_LABEL: Record<(typeof courtSurfaceValues)[number], string> = {
  CLAY: "Ґрунт",
  GRASS: "Трава",
  HARD: "Хард",
};

const COURT_SURFACE_LABEL_EN: typeof COURT_SURFACE_LABEL = { CLAY: "Clay", GRASS: "Grass", HARD: "Hard" };

export function courtSurfaceLabel(surface: (typeof courtSurfaceValues)[number], locale: Locale): string {
  return (locale === "en" ? COURT_SURFACE_LABEL_EN : COURT_SURFACE_LABEL)[surface];
}

export const COURT_SURFACE_VARIANT: Record<
  (typeof courtSurfaceValues)[number],
  "orange" | "green" | "slate"
> = {
  CLAY: "orange",
  GRASS: "green",
  HARD: "slate",
};
