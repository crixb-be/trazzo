import { describe, expect, it } from "vitest";
import { dailyDemand, hunterFlow, pumpFlow, storageDesign } from "./sanitary";

describe("dotación IS.010", () => {
  it.each([
    [180, 1500],
    [200, 1500],
    [250, 1700],
    [3000, 5000],
    [3150, 5200],
  ])("calcula %i m² de lote unifamiliar como %i L/d", (lotArea, expected) => {
    const result = dailyDemand({ kind: "unifamiliar", lotArea });
    expect(result.values).toMatchObject({ dailyLiters: expected, ref: "IS.010 · 2.2 a)" });
    expect(result.warnings.some((warning) => warning.includes("0107-2025-VIVIENDA"))).toBe(true);
  });

  it("suma departamentos por número de dormitorios", () => {
    expect(
      dailyDemand({ kind: "multifamiliar", units: { bedrooms2: 4, bedrooms3: 2 } }).values
        .dailyLiters,
    ).toBe(5800);
  });

  it.each([
    [30, 2000],
    [40, 2000],
    [40.5, 2025],
    [80, 4000],
    [150, 6000],
  ])("calcula para un comedor de %s m² una dotación de %i L/d", (diningArea, expected) => {
    expect(dailyDemand({ kind: "restaurante", diningArea }).values.dailyLiters).toBe(expected);
  });

  it("aplica el mínimo de comercio y la tasa por área útil en oficinas", () => {
    expect(dailyDemand({ kind: "comercio", usefulArea: 50 }).values.dailyLiters).toBe(500);
    expect(dailyDemand({ kind: "oficinas", usefulArea: 50 }).values.dailyLiters).toBe(300);
  });

  it("rechaza áreas y cantidades inválidas", () => {
    expect(dailyDemand({ kind: "unifamiliar", lotArea: NaN }).ok).toBe(false);
    expect(dailyDemand({ kind: "multifamiliar", units: { bedrooms1: 1.5 } }).ok).toBe(false);
  });
});

describe("almacenamiento y bombeo IS.010", () => {
  it.each([
    [1500, 1125, 1000, 1100],
    [6000, 4500, 2000, 2500],
  ])(
    "dimensiona almacenamiento combinado para %i L/d",
    (dailyLiters, cisternLiters, tankLiters, commercialTankLiters) => {
      const { ok, values, checks } = storageDesign(dailyLiters);
      expect(ok).toBe(true);
      expect(values).toMatchObject({ cisternLiters, tankLiters, commercialTankLiters });
      expect(checks).toHaveLength(2);
      for (const [dimensions, volume] of [
        [values.cisternDimensions!, values.cisternM3],
        [values.tankDimensions!, values.tankM3],
      ] as const) {
        expect(dimensions.usefulM3).toBeGreaterThanOrEqual(volume);
        for (const side of [dimensions.length, dimensions.width]) {
          expect(side * 20).toBeCloseTo(Math.round(side * 20));
        }
        expect(dimensions.totalHeight).toBeCloseTo(dimensions.usefulHeight + 0.45);
      }
    },
  );

  it("adiciona la reserva al depósito correspondiente", () => {
    expect(
      storageDesign(1500, { system: "solo-cisterna", fireReserveLiters: 600 }).values,
    ).toMatchObject({
      cisternLiters: 2100,
      tankDimensions: null,
      fireReserveDestination: "cisterna",
    });
    expect(
      storageDesign(500, { system: "solo-tanque", fireReserveLiters: 400 }).values,
    ).toMatchObject({
      tankLiters: 1400,
      cisternDimensions: null,
      fireReserveDestination: "tanque",
      commercialTankLiters: 2500,
    });
    expect(storageDesign(12000, { system: "solo-tanque" }).values.commercialTankLiters).toBeNull();
    expect(storageDesign(1500, { cisternUsefulHeight: 0 }).ok).toBe(false);
  });

  it("estima el mayor caudal entre Hunter y el llenado en dos horas", () => {
    expect(pumpFlow(0.25, 1000).values.flowLps).toBe(0.25);
    expect(pumpFlow(0.25, 3600).values.flowLps).toBe(0.5);
  });
});

describe("método de Hunter", () => {
  it("suma UH privadas, escoge el menor diámetro y calcula pérdida de carga", () => {
    const result = hunterFlow({
      use: "privado",
      counts: { "inodoro-tanque": 1, lavatorio: 1, ducha: 1 },
      length: 20,
    });
    expect(result.values).toMatchObject({ totalUH: 6, flowLps: 0.25, column: "tanque" });
    const { pipe, headLoss } = result.values;
    expect(pipe?.mm).toBe(15);
    expect(pipe!.velocity).toBeLessThanOrEqual(pipe!.maxVelocity);
    const slope = (10.674 * 0.00025 ** 1.852) / (150 ** 1.852 * 0.0174 ** 4.87);
    expect(headLoss?.meters).toBeCloseTo(slope * 20, 8);
  });

  it("usa la columna de válvula e ignora aparatos no aplicables", () => {
    const withValve = hunterFlow({
      use: "privado",
      counts: { "inodoro-valvula": 1, "urinario-valvula": 3 },
    });
    expect(withValve.values).toMatchObject({ totalUH: 6, column: "valvula", flowLps: 0.94 });
    expect(
      hunterFlow({ use: "privado", counts: { "urinario-valvula": 1, lavatorio: 1 } }).values,
    ).toMatchObject({
      totalUH: 1,
      column: "tanque",
      flowLps: 0.12,
    });
    expect(
      hunterFlow({ use: "publico", counts: { "urinario-valvula": 1, bide: 5 } }).values.flowLps,
    ).toBe(0.91);
  });

  it("interpola 11 UH y delimita la tabla en 600 UH", () => {
    expect(hunterFlow({ use: "privado", counts: { lavatorio: 11 } }).values.flowLps).toBeCloseTo(
      0.36,
    );
    const capped = hunterFlow({ use: "privado", counts: { lavatorio: 601 } });
    expect(capped.values.flowLps).toBe(5.34);
    expect(capped.warnings).toContain(
      "Fuera de tabla: usa el método de Hunter ampliado o cálculo detallado",
    );
  });

  it("rechaza una lista vacía o cantidades fraccionarias", () => {
    expect(hunterFlow({ use: "privado", counts: {} }).warnings).toContain(
      "Agrega al menos un aparato",
    );
    expect(hunterFlow({ use: "privado", counts: { ducha: 0.5 } }).ok).toBe(false);
  });
});
