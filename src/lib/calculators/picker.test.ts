import { describe, expect, it } from "vitest";
import {
  CALCULATOR_GROUPS,
  CALCULATOR_TABS,
  normalizeTab,
  parseRecentCalculators,
  recordRecentCalculator,
} from "./picker";

describe("calculator picker", () => {
  it("assigns each calculator tab to exactly one group", () => {
    expect(CALCULATOR_GROUPS.flatMap(({ ids }) => ids).sort()).toEqual(
      CALCULATOR_TABS.map(({ id }) => id).sort(),
    );
  });

  it("keeps known URL tabs and defaults to stairs", () => {
    expect(normalizeTab("techo")).toBe("techo");
    expect(normalizeTab("inventado")).toBe("escaleras");
    expect(normalizeTab(null)).toBe("escaleras");
  });

  it("validates, deduplicates and limits stored recents", () => {
    expect(
      parseRecentCalculators('["pies","pies",null,"no","luz","agua","pozos","techo"]'),
    ).toEqual(["pies", "luz", "agua", "pozos"]);
    expect(parseRecentCalculators("x")).toEqual([]);
    expect(parseRecentCalculators("{}")).toEqual([]);
    expect(parseRecentCalculators(null)).toEqual([]);
  });

  it("moves reopened calculators to the front and drops the oldest at four", () => {
    expect(recordRecentCalculator(["escaleras", "agua", "luz", "pozos"], "agua")).toEqual([
      "agua",
      "escaleras",
      "luz",
      "pozos",
    ]);
    expect(recordRecentCalculator(["escaleras", "agua", "luz", "pozos"], "rampas")).toEqual([
      "rampas",
      "escaleras",
      "agua",
      "luz",
    ]);
  });
});
