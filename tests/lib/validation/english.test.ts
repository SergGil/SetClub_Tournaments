import { describe, expect, it } from "vitest";

import { englishText } from "@/lib/validation/english";

describe("englishText", () => {
  const schema = englishText(10);

  // Three states (docs/I18N.md): leave the stored value, clear it, or set it.
  it("leaves the stored value alone when the field isn't sent at all", () => {
    expect(schema.parse(undefined)).toBeUndefined();
  });

  // "" from a form, null from a JSON API body (docs/MOBILE_API.md).
  it("clears it for an empty value or null, so the English page shows the Ukrainian text again", () => {
    expect(schema.parse("")).toBeNull();
    expect(schema.parse("   ")).toBeNull();
    expect(schema.parse(null)).toBeNull();
  });

  it("sets trimmed text", () => {
    expect(schema.parse("  Menu ")).toBe("Menu");
  });

  it("enforces the length limit after trimming", () => {
    expect(schema.safeParse(" 0123456789 ").success).toBe(true);
    const result = schema.safeParse("01234567890");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Максимум 10 символів");
  });
});
