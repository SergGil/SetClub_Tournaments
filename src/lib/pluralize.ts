import type { Locale } from "@/lib/i18n/locale";

/** [one, few, many] forms, e.g. ["матч", "матчі", "матчів"] for 1 / 2-4 / 5+. */
export type PluralForms = [one: string, few: string, many: string];

/** Ukrainian plural rule: 1→one, 2-4→few, 0/5-20→many (with the 11-14 exception). */
export function pluralizeUk(count: number, forms: PluralForms): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

/** A noun in both languages: Ukrainian one/few/many, English one/other (docs/I18N.md). */
export type Plural = { uk: PluralForms; en: [one: string, other: string] };

/** The word form for `count` in `locale` (Ukrainian by default, as before the English version). */
export function pluralize(count: number, forms: Plural, locale: Locale = "uk"): string {
  if (locale === "en") return Math.abs(count) === 1 ? forms.en[0] : forms.en[1];
  return pluralizeUk(count, forms.uk);
}

/** e.g. countLabel(3, MATCH_FORMS) -> "3 матчі", countLabel(3, MATCH_FORMS, "en") -> "3 matches" */
export function countLabel(count: number, forms: Plural, locale: Locale = "uk"): string {
  return `${count} ${pluralize(count, forms, locale)}`;
}

export const MATCH_FORMS: Plural = { uk: ["матч", "матчі", "матчів"], en: ["match", "matches"] };
export const PLAYER_FORMS: Plural = { uk: ["гравець", "гравці", "гравців"], en: ["player", "players"] };
export const TOURNAMENT_FORMS: Plural = { uk: ["турнір", "турніри", "турнірів"], en: ["tournament", "tournaments"] };
export const PARTICIPANT_FORMS: Plural = { uk: ["учасник", "учасники", "учасників"], en: ["participant", "participants"] };
export const WIN_FORMS: Plural = { uk: ["перемога", "перемоги", "перемог"], en: ["win", "wins"] };
export const LOSS_FORMS: Plural = { uk: ["поразка", "поразки", "поразок"], en: ["loss", "losses"] };
export const NEWS_FORMS: Plural = { uk: ["новина", "новини", "новин"], en: ["news post", "news posts"] };
export const PHOTO_FORMS: Plural = { uk: ["фото", "фото", "фото"], en: ["photo", "photos"] };
export const POINT_FORMS: Plural = { uk: ["бал", "бали", "балів"], en: ["point", "points"] };
export const TIE_FORMS: Plural = { uk: ["зустріч", "зустрічі", "зустрічей"], en: ["tie", "ties"] };
export const DIRECTION_FORMS: Plural = { uk: ["напрямок", "напрямки", "напрямків"], en: ["area", "areas"] };
export const RECORD_FORMS: Plural = { uk: ["запис", "записи", "записів"], en: ["record", "records"] };
