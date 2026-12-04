import { describe, expect, it } from "vitest";
import {
  projectStatusLabel,
  projectTypologyLabel,
  PROJECT_STATUSES,
  PROJECT_TYPOLOGIES,
} from "./labels";

describe("project labels", () => {
  it.each(PROJECT_TYPOLOGIES)("uses the form label for $value", ({ value, label }) => {
    expect(projectTypologyLabel(value)).toBe(label);
  });

  it.each(PROJECT_STATUSES)("uses the form label for $value", ({ value, label }) => {
    expect(projectStatusLabel(value)).toBe(label);
  });

  it("capitalizes other values and allows a fallback for empty typologies", () => {
    expect(projectTypologyLabel("uso mixto")).toBe("Uso mixto");
    expect(projectStatusLabel("en revisión")).toBe("En revisión");
    expect(projectTypologyLabel(" ")).toBe("");
  });
});
