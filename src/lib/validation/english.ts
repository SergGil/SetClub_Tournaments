import { z } from "zod";

/**
 * The English twin of an admin-entered text field (`nameEn`, `titleEn`… -
 * docs/I18N.md, "Контент з бази"). Optional everywhere, with three states:
 * not sent at all (an older form, or an API client that doesn't know the
 * field) leaves the stored value alone; an empty value clears it, so /en
 * shows the Ukrainian text again; any text sets it.
 */
export function englishText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Максимум ${max} символів`)
    .nullish()
    .transform((value) => (value == null ? undefined : value || null));
}
