"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * The collapsible "Англійська версія" block of an admin form: the `*En` twins
 * of the fields above it (docs/I18N.md, "Контент з бази"). Everything in it is
 * optional - a field left empty shows the Ukrainian text on the English
 * version of the site (/en). Starts open once something is filled in, so an
 * existing translation is never hidden from the admin editing it.
 */
export function EnglishFields({ open, children }: { open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="rounded-lg border bg-muted/20 p-3 [&[open]>summary]:mb-3">
      <summary className="cursor-pointer text-sm font-medium">
        Англійська версія <span className="font-normal text-muted-foreground">(необов&apos;язково, для /en)</span>
      </summary>
      <div className="flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Що не заповнено — англомовна версія сайту покаже текст, видимий у полі сірим, а якщо його немає —
          українську.
        </p>
        {children}
      </div>
    </details>
  );
}

type EnglishFieldProps = {
  id: string;
  name: string;
  label: string;
  maxLength: number;
  multiline?: boolean;
  /** Uncontrolled, like the rest of most admin forms. */
  defaultValue?: string | null;
  /** Controlled instead (the news dialog tracks every field for its "leave without saving?" check). */
  value?: string;
  onValueChange?: (value: string) => void;
  /**
   * The shipped English the site shows while this field is empty (panels,
   * café hero, prices). A placeholder, not a value: saving it would pin it,
   * and a later Ukrainian rewrite would then show stale English on /en.
   */
  fallback?: string | null;
  error?: string;
};

export function EnglishField({
  id,
  name,
  label,
  maxLength,
  multiline,
  defaultValue,
  value,
  onValueChange,
  fallback,
  error,
}: EnglishFieldProps) {
  const valueProps =
    value !== undefined
      ? {
          value,
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            onValueChange?.(event.target.value),
        }
      : { defaultValue: defaultValue ?? "" };
  const shared = {
    id,
    name,
    maxLength,
    lang: "en",
    placeholder: fallback ?? undefined,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
    ...valueProps,
  };
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? <Textarea {...shared} className="min-h-24 max-h-[40vh] resize-y" /> : <Input {...shared} />}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Whether any of a record's English twins is filled in - opens EnglishFields by default. */
export function hasEnglish(...values: (string | null | undefined)[]): boolean {
  return values.some((value) => Boolean(value?.trim()));
}
