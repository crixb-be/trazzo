import { describe, expect, it } from "vitest";
import { formatNormValue } from "./format";

describe("formatNormValue", () => {
  it.each([
    [1.2, "m", "1.20 m"],
    [2.5, "m", "2.50 m"],
    [0.6, "m", "0.60 m"],
    [1, "m ancho / 1.50 m descanso", "1.00 m ancho / 1.50 m descanso"],
    [0.005, "m/persona", "0.005 m/persona"],
    [10, "m²/persona", "10 m²/persona"],
    [1.5, "m²/persona", "1.5 m²/persona"],
    [4, "pisos", "4 pisos"],
    [3.8, "× 5.00 m", "3.80 × 5.00 m"],
    [10, "%", "10 %"],
    [0.12, "12% máximo según desnivel", "12% máximo según desnivel"],
    [1234.5, "m", "1234.50 m"],
    [1.23456, "m", "1.235 m"],
    [2, "", "2"],
  ])("formats %s %s as %s", (value, unit, expected) => {
    expect(formatNormValue(value, unit)).toBe(expected);
  });
});
