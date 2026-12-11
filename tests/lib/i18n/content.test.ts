import { describe, expect, it } from "vitest";

import { localizedNewsPost, localizedOptionalText, localizedText, tournamentName } from "@/lib/i18n/content";

describe("localizedText", () => {
  it("uses the English twin on the English version when it's filled in", () => {
    expect(localizedText("Меню", "Menu", "en")).toBe("Menu");
    expect(localizedText("Меню", "Menu", "uk")).toBe("Меню");
  });

  it.each([null, undefined, "", "   "])("falls back to the Ukrainian text for %j", (english) => {
    expect(localizedText("Меню", english, "en")).toBe("Меню");
  });

  it("handles an optional field that may itself be empty", () => {
    expect(localizedOptionalText(null, null, "en")).toBeNull();
    expect(localizedOptionalText("Опис", null, "en")).toBe("Опис");
    expect(localizedOptionalText(null, "Description", "en")).toBe("Description");
    expect(localizedOptionalText("Опис", "Description", "uk")).toBe("Опис");
  });

  it("names a tournament in the page's language", () => {
    expect(tournamentName({ name: "Кубок осені", nameEn: "Autumn Cup" }, "en")).toBe("Autumn Cup");
    expect(tournamentName({ name: "Кубок осені" }, "en")).toBe("Кубок осені");
  });
});

describe("localizedNewsPost", () => {
  const post = { id: "n1", title: "Заголовок", body: "Текст", titleEn: "Title", bodyEn: "Text" };

  it("swaps title and body together on the English version", () => {
    expect(localizedNewsPost(post, "en")).toEqual({ ...post, title: "Title", body: "Text" });
    expect(localizedNewsPost(post, "uk")).toBe(post);
  });

  // A translated title over a Ukrainian body would read as a broken page.
  it("keeps the Ukrainian post when only half of it is translated", () => {
    expect(localizedNewsPost({ ...post, bodyEn: null }, "en").title).toBe("Заголовок");
    expect(localizedNewsPost({ ...post, titleEn: " " }, "en").body).toBe("Текст");
  });
});
