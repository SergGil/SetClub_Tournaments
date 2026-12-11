import { describe, expect, it } from "vitest";

import { ordinalEn, translateLabel } from "@/lib/i18n/data-labels";
import { PLAYOFF_ROUNDS } from "@/lib/playoff-rounds";

describe("translateLabel", () => {
  it.each([
    ["Фінал", "Final"],
    ["1/2", "Semifinal"],
    ["За 3 місце", "3rd place match"],
    ["За 5-8 місце", "Places 5–8"],
    ["Група за 9–12 місце", "Group for places 9–12"],
    ["Півфінал за 5-8", "Semifinal for places 5–8"],
    ["Група А", "Group A"],
    ["Група B", "Group B"],
    ["Група 2", "Group 2"],
    ["3 коло", "Round 3"],
    ["Команда 1", "Team 1"],
    ["Gold (сіяні)", "Gold (seeded)"],
    [" Фінал ", "Final"],
  ])("%s -> %s", (label, english) => {
    expect(translateLabel(label, "en")).toBe(english);
  });

  it("shows an admin's own label that matches nothing as typed", () => {
    expect(translateLabel("Суперфінал сезону", "en")).toBe("Суперфінал сезону");
  });

  it("never touches the Ukrainian version", () => {
    expect(translateLabel("Фінал", "uk")).toBe("Фінал");
  });

  // Every round name the bracket code stores has an English name.
  it("translates every stored playoff round", () => {
    for (const round of PLAYOFF_ROUNDS) expect(translateLabel(round, "en")).not.toMatch(/[а-яіїєґ]/i);
  });
});

describe("ordinalEn", () => {
  it.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [4, "4th"],
    [11, "11th"],
    [12, "12th"],
    [13, "13th"],
    [21, "21st"],
    [112, "112th"],
  ])("%i -> %s", (n, ordinal) => {
    expect(ordinalEn(n)).toBe(ordinal);
  });
});
