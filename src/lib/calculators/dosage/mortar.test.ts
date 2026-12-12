import { describe, expect, it } from "vitest";
import { calculateMortar } from "./mortar";
import { DEFAULT_DOSAGE_STATE } from "./storage";
import { DOSAGE_REFERENCE_NOTE } from "./tables";

const input = DEFAULT_DOSAGE_STATE.mortar;

describe("dosificación de mortero", () => {
  it("calcula el mortero 1:5 de tarrajeo con arena fina, área y espesor", () => {
    const result = calculateMortar(input);
    expect(result.ok).toBe(true);
    expect(result.values.netVolume).toBeCloseTo(0.15);
    expect(result.values.grossVolume).toBeCloseTo(0.165);
    expect(result.values.materials.map(({ key }) => key)).toEqual([
      "cemento",
      "arena-fina",
      "agua",
    ]);
    expect(result.values.materials[0].quantity).toBeCloseTo(0.165 * 7.4);
    expect(result.values.materials[1].quantity).toBeCloseTo(0.165 * 1.05);
    expect(result.values.materials[2].quantity).toBeCloseTo(0.165 * 240);
  });

  it("calcula el mortero 1:4 de asentado por volumen directo con arena gruesa", () => {
    const result = calculateMortar({
      ...input,
      use: "asentado",
      ratio: "1:4",
      mode: "volumen",
      volume: 2,
      thicknessCm: 0,
      wastePercent: 0,
    });
    expect(result.ok).toBe(true);
    expect(result.values.netVolume).toBe(2);
    expect(result.values.materials).toEqual([
      { key: "cemento", quantity: 17.8 },
      { key: "arena-gruesa", quantity: 2 },
      { key: "agua", quantity: 500 },
    ]);
    expect(result.warnings).toEqual([DOSAGE_REFERENCE_NOTE]);
  });

  it.each([0.4, 4.1])("advierte con un espesor de %s cm y mantiene el cálculo", (thicknessCm) => {
    const result = calculateMortar({ ...input, thicknessCm, wastePercent: 30 });
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([
      expect.stringContaining("desperdicio supera"),
      expect.stringContaining("espesor está fuera"),
      DOSAGE_REFERENCE_NOTE,
    ]);
  });

  it.each([
    { area: 0 },
    { thicknessCm: Infinity },
    { thicknessCm: -1 },
    { volume: 0, mode: "volumen" },
    { wastePercent: 51 },
  ] as const)("rechaza entradas inválidas %j", (patch) =>
    expect(calculateMortar({ ...input, ...patch }).ok).toBe(false),
  );
});
