import { describe, expect, it } from "vitest";
import { calculateConcrete } from "./concrete";
import { DEFAULT_DOSAGE_STATE } from "./storage";
import { DOSAGE_REFERENCE_NOTE } from "./tables";

const input = DEFAULT_DOSAGE_STATE.concrete;

describe("dosificación de concreto", () => {
  it.each([
    [140, "1 : 2.5 : 3.5", 7.01, 0.51, 0.64, 184],
    [175, "1 : 2.5 : 2.5", 8.43, 0.54, 0.55, 185],
    [210, "1 : 2 : 2", 9.73, 0.52, 0.53, 186],
    [245, "1 : 1.5 : 1.5", 11.5, 0.5, 0.51, 187],
    [280, "1 : 1 : 1.5", 13.34, 0.45, 0.51, 189],
  ] as const)("aplica la mezcla de f'c %i por m³", (fc, proportion, cement, sand, stone, water) => {
    const result = calculateConcrete({ ...input, fc, mode: "volumen", volume: 1, wastePercent: 0 });
    expect(result.ok).toBe(true);
    expect(result.values.mix?.proportion).toBe(proportion);
    expect(result.values.materials).toEqual([
      { key: "cemento", quantity: cement },
      { key: "arena-gruesa", quantity: sand },
      { key: "piedra", quantity: stone },
      { key: "agua", quantity: water },
    ]);
  });

  it("multiplica el volumen por los elementos y aplica el desperdicio sin redondear", () => {
    const { ok, values } = calculateConcrete({ ...input, length: 1.2, elements: 5 });
    expect(ok).toBe(true);
    expect(values.netVolume).toBeCloseTo(3.6);
    expect(values.grossVolume).toBeCloseTo(3.78);
    expect(values.materials[0].quantity).toBeCloseTo(3.78 * 9.73);
  });

  it.each([
    { volume: 0, mode: "volumen" },
    { volume: Infinity, mode: "volumen" },
    { height: NaN },
    { width: -1 },
    { elements: 1.5 },
    { elements: 0 },
    { wastePercent: -1 },
    { wastePercent: 50.1 },
  ] as const)("rechaza entradas inválidas %j", (patch) => {
    expect(calculateConcrete({ ...input, ...patch })).toMatchObject({
      ok: false,
      values: { materials: [] },
      checks: [],
      warnings: expect.arrayContaining([DOSAGE_REFERENCE_NOTE]),
    });
  });

  it("advierte desde más de 25 % y permite hasta 50 %", () => {
    expect(calculateConcrete({ ...input, wastePercent: 25 }).warnings).toEqual([
      DOSAGE_REFERENCE_NOTE,
    ]);
    const result = calculateConcrete({ ...input, wastePercent: 50 });
    expect(result.ok).toBe(true);
    expect(result.warnings[0]).toContain("supera el 25 %");
  });
});
