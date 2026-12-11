"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";

import { EnglishField, EnglishFields, hasEnglish } from "@/components/admin/english-fields";
import { RequiredMark } from "@/components/admin/required-mark";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createTournamentAction, updateTournamentAction } from "@/lib/actions/tournaments";
import type { ActionState } from "@/lib/actions/tournaments";
import {
  COURT_SURFACE_LABEL,
  TOURNAMENT_FORMAT_LABEL,
  TOURNAMENT_STATUS_LABEL,
  courtSurfaceValues,
  tournamentFormatValues,
  tournamentStatusValues,
} from "@/lib/validation/tournament";

function toDateInputValue(date: Date | string) {
  return new Date(date).toISOString().slice(0, 10);
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Збереження…" : label}
    </Button>
  );
}

type TournamentFormProps = {
  tournament?: {
    id: string;
    name: string;
    description: string | null;
    nameEn?: string | null;
    descriptionEn?: string | null;
    format: (typeof tournamentFormatValues)[number];
    status: (typeof tournamentStatusValues)[number];
    surface: (typeof courtSurfaceValues)[number];
    isWomensOnly: boolean;
    startDate: Date | string;
    endDate: Date | string;
    _count: { matches: number };
  };
};

const initialState: ActionState = {};

export function TournamentForm({ tournament }: TournamentFormProps) {
  const action = tournament ? updateTournamentAction : createTournamentAction;
  const [state, formAction] = useActionState(action, initialState);
  const fieldErrors = state.fieldErrors ?? {};
  const formatLocked = Boolean(tournament && tournament._count.matches > 0);
  const [nameLength, setNameLength] = useState(tournament?.name.length ?? 0);
  const [descriptionLength, setDescriptionLength] = useState(tournament?.description?.length ?? 0);
  const [isWomensOnly, setIsWomensOnly] = useState(tournament?.isWomensOnly ?? false);

  return (
    <form
      action={formAction}
      className="flex max-w-lg flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6"
    >
      {tournament && <input type="hidden" name="id" value={tournament.id} />}

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="name">
            Назва турніру
            <RequiredMark />
          </Label>
          <span className="text-xs text-muted-foreground">{nameLength}/150</span>
        </div>
        <Input
          id="name"
          name="name"
          defaultValue={tournament?.name}
          required
          maxLength={150}
          onChange={(e) => setNameLength(e.target.value.length)}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? "name-error" : undefined}
        />
        {fieldErrors.name && (
          <p id="name-error" className="text-sm text-destructive">
            {fieldErrors.name}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="description">Опис (опційно)</Label>
          <span className="text-xs text-muted-foreground">{descriptionLength}/2000</span>
        </div>
        <Textarea
          id="description"
          name="description"
          defaultValue={tournament?.description ?? ""}
          rows={3}
          maxLength={2000}
          onChange={(e) => setDescriptionLength(e.target.value.length)}
        />
      </div>

      <EnglishFields open={hasEnglish(tournament?.nameEn, tournament?.descriptionEn)}>
        <EnglishField
          id="nameEn"
          name="nameEn"
          label="Tournament name"
          maxLength={150}
          defaultValue={tournament?.nameEn}
          error={fieldErrors.nameEn}
        />
        <EnglishField
          id="descriptionEn"
          name="descriptionEn"
          label="Description"
          maxLength={2000}
          multiline
          defaultValue={tournament?.descriptionEn}
          error={fieldErrors.descriptionEn}
        />
      </EnglishFields>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="startDate">
            Дата початку
            <RequiredMark />
          </Label>
          <Input
            id="startDate"
            name="startDate"
            type="date"
            defaultValue={tournament ? toDateInputValue(tournament.startDate) : undefined}
            required
            aria-invalid={Boolean(fieldErrors.startDate)}
            aria-describedby={fieldErrors.startDate ? "startDate-error" : undefined}
          />
          {fieldErrors.startDate && (
            <p id="startDate-error" className="text-sm text-destructive">
              {fieldErrors.startDate}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="endDate">
            Дата завершення
            <RequiredMark />
          </Label>
          <Input
            id="endDate"
            name="endDate"
            type="date"
            defaultValue={tournament ? toDateInputValue(tournament.endDate) : undefined}
            required
            aria-invalid={Boolean(fieldErrors.endDate)}
            aria-describedby={fieldErrors.endDate ? "endDate-error" : undefined}
          />
          {fieldErrors.endDate && (
            <p id="endDate-error" className="text-sm text-destructive">
              {fieldErrors.endDate}
            </p>
          )}
        </div>
      </div>

      {/* sm:grid-cols-2, not -3 - "Одиночний (1×1)" (the longest format
          label) doesn't fit a 3-way split of this max-w-lg card's width
          without truncating; 2 columns (Покриття wraps to its own row)
          gives every trigger enough room to show its value in full. */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="format">Формат</Label>
          {/* A disabled form control is excluded from FormData entirely (native
              HTML behavior, not just this Select) - without this, locking the
              picker below to prevent a format change also silently dropped
              `format` from every submit while matches exist, failing zod
              validation on a plain name/date edit that never touched it. Same
              conditional-name pattern as the round picker in
              create-match-dialog.tsx: whichever field actually represents the
              submitted value owns the `name`, never both at once. */}
          {formatLocked && tournament && (
            <input type="hidden" name="format" value={tournament.format} />
          )}
          <Select
            items={TOURNAMENT_FORMAT_LABEL}
            name={formatLocked ? undefined : "format"}
            defaultValue={tournament?.format ?? "SINGLES"}
            disabled={formatLocked}
          >
            <SelectTrigger
              id="format"
              className="w-full"
              title={formatLocked ? "У турнірі вже є матчі — спершу видаліть їх, щоб змінити формат" : undefined}
              aria-invalid={Boolean(fieldErrors.format)}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tournamentFormatValues.map((value) => (
                <SelectItem key={value} value={value}>
                  {TOURNAMENT_FORMAT_LABEL[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {formatLocked && (
            <p className="text-xs text-muted-foreground">
              У турнірі вже є матчі — спершу видаліть їх, щоб змінити формат.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="status">Статус</Label>
          <Select items={TOURNAMENT_STATUS_LABEL} name="status" defaultValue={tournament?.status ?? "UPCOMING"}>
            <SelectTrigger id="status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tournamentStatusValues.map((value) => (
                <SelectItem key={value} value={value}>
                  {TOURNAMENT_STATUS_LABEL[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="surface">Покриття</Label>
          <Select items={COURT_SURFACE_LABEL} name="surface" defaultValue={tournament?.surface ?? "CLAY"}>
            <SelectTrigger id="surface" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {courtSurfaceValues.map((value) => (
                <SelectItem key={value} value={value}>
                  {COURT_SURFACE_LABEL[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Hidden input (not the Checkbox's own name) carries the actual submitted
          value - a native checkbox is omitted from FormData entirely when
          unchecked, but this base-ui Checkbox is a controlled ARIA widget with
          no native form participation of its own either way. */}
      <input type="hidden" name="isWomensOnly" value={isWomensOnly ? "true" : "false"} />
      <div className="flex items-center gap-2">
        <Checkbox
          id="isWomensOnly"
          checked={isWomensOnly}
          onCheckedChange={(checked) => setIsWomensOnly(checked === true)}
        />
        <Label htmlFor="isWomensOnly" className="font-normal">
          Жіночий турнір
        </Label>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        Матчі жіночого турніру не враховуються в загальному рейтингу клубу (SET.club, Glicko-2,
        OpenSkill) — для них рахується окремий жіночий рейтинг.
      </p>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div>
        <SubmitButton label={tournament ? "Зберегти зміни" : "Створити турнір"} />
      </div>
    </form>
  );
}
