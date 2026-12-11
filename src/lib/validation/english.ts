import { z } from "zod";

/**
 * The English twin of an admin-entered text field (`nameEn`, `titleEn`… -
 * docs/I18N.md, "Контент з бази"). Optional everywhere, with three states:
 * not sent at all (an older form, or an API client that doesn't know the
 * field) leaves the stored value alone; `""` or `null` clears it, so /en
 * shows the Ukrainian text again; any text sets it. Form actions pass
 * `formData.get(name) ?? undefined`, since FormData says null for a field
 * that isn't there.
 */
export function englishText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Максимум ${max} символів`)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));
}
