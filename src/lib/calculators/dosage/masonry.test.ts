import { describe, expect, it } from "vitest";
import { calculateMasonry } from "./masonry";
import { DEFAULT_DOSAGE_STATE } from "./storage";

const input = DEFAULT_DOSAGE_STATE.masonry;

describe("metrado de albañilería", () => {
  it("calcula ladrillo KK18 de soga con junta de 1.5 cm", () => {
    const result = calculateMasonry(input);
    const { bricksPerM2, mortarPerM2, wallThicknessCm, bricks, mortarVolume, materials } =
      result.values;
    expect(result.ok).toBe(true);
    expect(bricksPerM2).toBeCloseTo(37.35, 2);
    expect(mortarPerM2).toBeCloseTo(0.0251, 4);
    expect(wallThicknessCm).toBe(13);
    expect(bricks).toBeCloseTo(bricksPerM2 * 10 * 1.07);
    expect(mortarVolume).toBeCloseTo(mortarPerM2 * 10 * 1.07);
    expect(materials).toEqual([
      { key: "ladrillo-kk18", quantity: bricks },
      { key: "cemento", quantity: mortarVolume * 8.9 },
      { key: "arena-gruesa", quantity: mortarVolume },
      { key: "agua", quantity: mortarVolume * 250 },
    ]);
    expect(result.warnings[0]).toContain("ladrillos huecos");
  });

  it.each([
    ["pandereta", "cabeza", 23, 0.13 * 0.1],
    ["caravista", "canto", 9, 0.25 * 0.13],
  ] as const)("usa la cara y el espesor de %s de %s", (brick, bond, thickness, moduleArea) => {
    const { ok, values } = calculateMasonry({
      ...input,
      brick,
      bond,
      jointCm: 1,
      mortarRatio: "1:5",
    });
    expect(ok).toBe(true);
    expect(values.wallThicknessCm).toBe(thickness);
    expect(values.bricksPerM2).toBeCloseTo(1 / moduleArea);
    expect(values.materials[0].key).toBe("ladrillo-" + brick);
    expect(values.materials[1].quantity).toBeCloseTo(values.mortarVolume * 7.4);
  });

  it.each([0.99, 1.51, NaN])("rechaza una junta de %s cm", (jointCm) => {
    const result = calculateMasonry({ ...input, jointCm });
    expect(result.ok).toBe(false);
    expect(result.warnings[0]).toBe("La junta debe estar entre 1.0 y 1.5 cm");
  });

  it("valida el área y el desperdicio", () => {
    expect(calculateMasonry({ ...input, area: 0 }).ok).toBe(false);
    expect(calculateMasonry({ ...input, wastePercent: Infinity }).ok).toBe(false);
    expect(calculateMasonry({ ...input, wastePercent: 26 }).warnings[0]).toContain(
      "desperdicio supera",
    );
  });
});
