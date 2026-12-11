"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import { EnglishField, EnglishFields, hasEnglish } from "@/components/admin/english-fields";
import { RequiredMark } from "@/components/admin/required-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateTennisPricingAction } from "@/lib/actions/tennis-pricing";
import type { ActionState } from "@/lib/actions/tennis-pricing";
import { tennisPriceList } from "@/lib/tennis-pricing";
import type { TennisPriceEnglish, TennisPriceKey, TennisPrices } from "@/lib/tennis-pricing";
import { TENNIS_PRICING_LIMITS, tennisPriceFieldName } from "@/lib/validation/tennis-pricing";

const initialState: ActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Збереження…" : "Зберегти ціни"}
    </Button>
  );
}

/** Label + control + its error line, wired together by id. */
function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: (aria: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {label}
        <RequiredMark />
      </Label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined })}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The whole /tennis/pricing text in one form: the intro line and the four
 * fixed positions (docs/TENNIS_PRICING.md). One save for everything - prices
 * usually change together, and a half-saved price list is worse than none.
 */
export function TennisPricingForm({
  intro,
  prices,
  savedEn,
  englishFallback,
}: {
  intro: string;
  /** Ukrainian as shown; the English in it carries the shipped fallback, used only as placeholders. */
  prices: TennisPrices;
  /** The English as saved - what the English fields edit (see EnglishField's `fallback`). */
  savedEn: { introEn: string | null; prices: Record<TennisPriceKey, TennisPriceEnglish> };
  englishFallback?: { introEn?: string | null };
}) {
  const [state, formAction] = useActionState(updateTennisPricingAction, initialState);
  const fieldErrors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.success) toast.success("Ціни збережено");
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div>
        <p className="font-medium">Ціни та послуги</p>
        <p className="text-sm text-muted-foreground">
          Ціну пишіть числом у гривнях, без «₴» — на сайті вона з&apos;явиться як «400 ₴». Ціни оренди корту й
          прокату інвентаря також цитує відповідь «Скільки коштує оренда тенісного корту?» на головній.
        </p>
      </div>

      <Field id="tennis-pricing-intro" label="Текст під заголовком" error={fieldErrors.intro}>
        {(aria) => (
          <Textarea
            {...aria}
            name="intro"
            defaultValue={intro}
            rows={2}
            required
            maxLength={TENNIS_PRICING_LIMITS.intro}
          />
        )}
      </Field>

      <EnglishFields open={hasEnglish(savedEn.introEn)}>
        <EnglishField
          id="tennis-pricing-intro-en"
          name="introEn"
          label="Intro"
          maxLength={TENNIS_PRICING_LIMITS.intro}
          multiline
          defaultValue={savedEn.introEn}
          fallback={englishFallback?.introEn}
          error={fieldErrors.introEn}
        />
      </EnglishFields>

      <div className="grid gap-4 md:grid-cols-2">
        {tennisPriceList(prices).map(({ key, label, price, unit, description, labelEn, unitEn, descriptionEn }) => {
          const idPrefix = `tennis-price-${key.toLowerCase()}`;
          const saved = savedEn.prices[key];
          const error = (field: "label" | "price" | "unit" | "description" | "labelEn" | "unitEn" | "descriptionEn") =>
            fieldErrors[tennisPriceFieldName(key, field)];
          return (
            <fieldset key={key} className="flex flex-col gap-3 rounded-lg border p-4">
              <legend className="px-1 text-sm font-medium">{label}</legend>
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                <Field id={`${idPrefix}-label`} label="Назва" error={error("label")}>
                  {(aria) => (
                    <Input
                      {...aria}
                      name={tennisPriceFieldName(key, "label")}
                      defaultValue={label}
                      required
                      maxLength={TENNIS_PRICING_LIMITS.label}
                    />
                  )}
                </Field>
                <Field id={`${idPrefix}-price`} label="Ціна, ₴" error={error("price")}>
                  {(aria) => (
                    <Input
                      {...aria}
                      name={tennisPriceFieldName(key, "price")}
                      type="number"
                      inputMode="numeric"
                      defaultValue={price}
                      required
                      min={1}
                      max={TENNIS_PRICING_LIMITS.price}
                      step={1}
                    />
                  )}
                </Field>
              </div>
              <Field id={`${idPrefix}-unit`} label="Підпис під ціною" error={error("unit")}>
                {(aria) => (
                  <Input
                    {...aria}
                    name={tennisPriceFieldName(key, "unit")}
                    defaultValue={unit}
                    required
                    maxLength={TENNIS_PRICING_LIMITS.unit}
                    placeholder="1 година"
                  />
                )}
              </Field>
              <Field id={`${idPrefix}-description`} label="Опис" error={error("description")}>
                {(aria) => (
                  <Textarea
                    {...aria}
                    name={tennisPriceFieldName(key, "description")}
                    defaultValue={description}
                    rows={2}
                    required
                    maxLength={TENNIS_PRICING_LIMITS.description}
                  />
                )}
              </Field>
              <EnglishFields open={hasEnglish(saved.labelEn, saved.unitEn, saved.descriptionEn)}>
                <EnglishField
                  id={`${idPrefix}-label-en`}
                  name={tennisPriceFieldName(key, "labelEn")}
                  label="Name"
                  maxLength={TENNIS_PRICING_LIMITS.label}
                  defaultValue={saved.labelEn}
                  fallback={labelEn}
                  error={error("labelEn")}
                />
                <EnglishField
                  id={`${idPrefix}-unit-en`}
                  name={tennisPriceFieldName(key, "unitEn")}
                  label="Caption under the price (e.g. “1 hour”)"
                  maxLength={TENNIS_PRICING_LIMITS.unit}
                  defaultValue={saved.unitEn}
                  fallback={unitEn}
                  error={error("unitEn")}
                />
                <EnglishField
                  id={`${idPrefix}-description-en`}
                  name={tennisPriceFieldName(key, "descriptionEn")}
                  label="Description"
                  maxLength={TENNIS_PRICING_LIMITS.description}
                  multiline
                  defaultValue={saved.descriptionEn}
                  fallback={descriptionEn}
                  error={error("descriptionEn")}
                />
              </EnglishFields>
            </fieldset>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        Якщо підпис починається з «1 година», сайт пише ціну як погодинну («400 ₴/год» в описі для Google); інакше
        цитує підпис як є.
      </p>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div>
        <SubmitButton />
      </div>
    </form>
  );
}
