"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import { EnglishField, EnglishFields, hasEnglish } from "@/components/admin/english-fields";
import { RequiredMark } from "@/components/admin/required-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateCoffeePageSettingsAction } from "@/lib/actions/coffee-settings";
import type { ActionState } from "@/lib/actions/coffee-settings";

const initialState: ActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Збереження…" : "Зберегти"}
    </Button>
  );
}

export function CoffeeHeroForm({
  heroTitle,
  heroSubtitle,
  heroTitleEn,
  heroSubtitleEn,
  englishFallback,
}: {
  heroTitle: string;
  heroSubtitle: string;
  /** As saved - not the shipped fallback (see EnglishField's `fallback`). */
  heroTitleEn?: string | null;
  heroSubtitleEn?: string | null;
  englishFallback?: { heroTitleEn?: string | null; heroSubtitleEn?: string | null };
}) {
  const [state, formAction] = useActionState(updateCoffeePageSettingsAction, initialState);
  const fieldErrors = state.fieldErrors ?? {};
  const [titleLength, setTitleLength] = useState(heroTitle.length);
  const [subtitleLength, setSubtitleLength] = useState(heroSubtitle.length);

  // The toast itself IS a legitimate effect (an imperative call into an
  // external system, not a setState) - stays in useEffect so it fires once
  // per action result rather than once per render.
  useEffect(() => {
    if (state.success) toast.success("Заголовок сторінки збережено");
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div>
        <p className="font-medium">Заголовок сторінки «Меню»</p>
        <p className="text-xs text-muted-foreground">Текст над списком напоїв на /coffee.</p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="hero-title">
            Заголовок
            <RequiredMark />
          </Label>
          <span className="text-xs text-muted-foreground">{titleLength}/60</span>
        </div>
        <Input
          id="hero-title"
          name="heroTitle"
          defaultValue={heroTitle}
          required
          maxLength={60}
          onChange={(e) => setTitleLength(e.target.value.length)}
          aria-invalid={Boolean(fieldErrors.heroTitle)}
          aria-describedby={fieldErrors.heroTitle ? "hero-title-error" : undefined}
        />
        {fieldErrors.heroTitle && (
          <p id="hero-title-error" className="text-sm text-destructive">
            {fieldErrors.heroTitle}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="hero-subtitle">
            Підзаголовок
            <RequiredMark />
          </Label>
          <span className="text-xs text-muted-foreground">{subtitleLength}/200</span>
        </div>
        <Textarea
          id="hero-subtitle"
          name="heroSubtitle"
          defaultValue={heroSubtitle}
          required
          rows={2}
          maxLength={200}
          onChange={(e) => setSubtitleLength(e.target.value.length)}
          aria-invalid={Boolean(fieldErrors.heroSubtitle)}
          aria-describedby={fieldErrors.heroSubtitle ? "hero-subtitle-error" : undefined}
        />
        {fieldErrors.heroSubtitle && (
          <p id="hero-subtitle-error" className="text-sm text-destructive">
            {fieldErrors.heroSubtitle}
          </p>
        )}
      </div>

      <EnglishFields open={hasEnglish(heroTitleEn, heroSubtitleEn)}>
        <EnglishField
          id="hero-title-en"
          name="heroTitleEn"
          label="Title"
          maxLength={60}
          defaultValue={heroTitleEn}
          fallback={englishFallback?.heroTitleEn}
          error={fieldErrors.heroTitleEn}
        />
        <EnglishField
          id="hero-subtitle-en"
          name="heroSubtitleEn"
          label="Subtitle"
          maxLength={200}
          multiline
          defaultValue={heroSubtitleEn}
          fallback={englishFallback?.heroSubtitleEn}
          error={fieldErrors.heroSubtitleEn}
        />
      </EnglishFields>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div>
        <SubmitButton />
      </div>
    </form>
  );
}
