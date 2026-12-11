import { z } from "zod";

import { englishText } from "@/lib/validation/english";
import { tournamentFormatValues, tournamentStatusValues } from "@/lib/validation/tournament";

export type { TournamentFormat, TournamentStatus } from "@/lib/validation/tournament";

// No court-surface field - padel courts are a standardized enclosed surface,
// unlike Tennis's CLAY/GRASS/HARD (see prisma/schema.prisma's PadelTournament
// comment). Otherwise identical to tournamentFormSchema.
export const padelTournamentFormSchema = z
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
    // Same coercion as tournamentFormSchema.isWomensOnly (boolean from the mobile JSON body,
    // "true"/"false" from the web form's hidden input, null when absent) - default false.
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

export type PadelTournamentFormInput = z.infer<typeof padelTournamentFormSchema>;

export { TOURNAMENT_FORMAT_LABEL, TOURNAMENT_STATUS_LABEL, TOURNAMENT_STATUS_VARIANT } from "@/lib/validation/tournament";
