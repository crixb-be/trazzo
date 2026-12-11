import { describe, expect, it } from "vitest";
import { feederDesign, maxDemand, type FixedLoad } from "./electrical";

function load(kind: FixedLoad["kind"], watts: number, quantity = 1): FixedLoad {
  return { id: kind, kind, label: kind, watts, quantity };
}

describe("máxima demanda CNE", () => {
  it.each([
    [90, 2500],
    [120, 3500],
    [200, 4500],
  ])("calcula la carga básica de %i m²", (area, expected) => {
    expect(maxDemand({ area, loads: [] }).values.maxDemandW).toBe(expected);
  });

  it.each([
    [8000, 6000],
    [14000, 6800],
  ])("aplica el factor a cada cocina de %i W", (watts, expected) => {
    expect(maxDemand({ area: 120, loads: [load("cocina", watts, 2)] }).values.rows[1].demandW).toBe(
      expected * 2,
    );
  });

  it("aplica 25 % a la terma de 2 kW si hay cocina eléctrica", () => {
    const result = maxDemand({ area: 120, loads: [load("terma", 2000), load("cocina", 8000)] });
    expect(result.values.rows[1]).toMatchObject({ demandW: 500, factor: 0.25 });
    expect(result.values.maxDemandW).toBe(10000);
  });

  it("sin cocina, aplica el tramo de 6 kW al acumulado", () => {
    const result = maxDemand({ area: 120, loads: [load("terma", 2000), load("secadora", 5000)] });
    expect(result.values.maxDemandW - 3500).toBe(6250);
    expect(result.values.rows[2]).toMatchObject({ demandW: 4250, factor: 0.85 });
  });

  it("distingue cargas incluidas, aire, electrobomba y criterio conservador", () => {
    const loads = [
      load("terma", 1500),
      load("electrobomba", 750),
      load("aire", 1200),
      load("electrobomba", 2000),
    ];
    const cne = maxDemand({ area: 120, loads });
    expect(cne.values.rows.slice(1).map(({ demandW }) => demandW)).toEqual([0, 750, 1200, 2000]);
    const conservative = maxDemand({ area: 120, loads, criterion: "conservador" });
    expect(conservative.values.rows[1].demandW).toBe(1500);
    expect(conservative.values.maxDemandW).toBe(conservative.values.installedW);
  });

  it("rechaza áreas y cargas inválidas", () => {
    expect(maxDemand({ area: 0, loads: [] }).ok).toBe(false);
    expect(maxDemand({ area: 120, loads: [load("terma", 1500, 2.5)] }).ok).toBe(false);
  });
});

describe("alimentador y protección CNE", () => {
  it("coordina el ITM de 80 A con conductor NH-80 de 25 mm²", () => {
    const { ok, values } = feederDesign({ maxDemandW: 10000 });
    expect(ok).toBe(true);
    expect(values.In).toBeCloseTo(50.51);
    expect(values.Id).toBeCloseTo(63.13);
    expect(values.breaker).toMatchObject({ amps: 80, poles: 2 });
    expect(values.conductor).toMatchObject({ mm2: 25, ampacity: 103 });
    expect(values.dropPercent).toBeLessThanOrEqual(2.5);
    expect(values.description).toContain("1 × 16 mm² (T)");
  });

  it("calcula un alimentador trifásico y usa la capacidad de THW-90", () => {
    const { values } = feederDesign({ maxDemandW: 10000, system: "3f-380", conductor: "THW-90" });
    expect(values.In).toBeCloseTo(10000 / (Math.sqrt(3) * 380 * 0.9));
    expect(values.breaker).toMatchObject({ amps: 25, poles: 3 });
    expect(values.conductor).toMatchObject({ type: "THW-90", mm2: 2.5, ampacity: 28 });
  });

  it("aumenta la sección mínima por caída de tensión", () => {
    const { values, ok } = feederDesign({ maxDemandW: 10000, length: 100 });
    expect(ok).toBe(true);
    expect(values.conductor).toMatchObject({ mm2: 50, upsizedForDrop: true });
    expect(values.dropPercent).toBeLessThanOrEqual(2.5);
  });

  it("advierte cuando se exceden la sección o el ITM de la tabla", () => {
    const long = feederDesign({ maxDemandW: 10000, length: 1000 });
    expect(long.ok).toBe(false);
    expect(long.values.conductor?.mm2).toBe(120);
    expect(long.checks).toContainEqual(
      expect.objectContaining({ pass: false, ref: "CNE-Utilización · 050-102" }),
    );
    const high = feederDesign({ maxDemandW: 50000 });
    expect(high.ok).toBe(false);
    expect(high.values.breaker).toBeNull();
    expect(high.values.conductor).toBeNull();
    expect(feederDesign({ maxDemandW: 10000, powerFactor: 0 }).ok).toBe(false);
  });
});
