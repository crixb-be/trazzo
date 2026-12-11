import { describe, expect, it } from "vitest";
import { calculateSteel } from "./steel";
import { DEFAULT_DOSAGE_STATE } from "./storage";

const input = DEFAULT_DOSAGE_STATE.steel;

describe("metrado de acero corrugado", () => {
  it("pide 100 varillas para 100 piezas de 5 m cuando gobierna el corte", () => {
    const { ok, values } = calculateSteel({ ...input, pieceLength: 5, pieces: 100 });
    expect(ok).toBe(true);
    expect(values).toMatchObject({
      totalLength: 500,
      lengthWithWaste: 525,
      piecesPerBar: 1,
      barsByLength: 59,
      barsByCut: 100,
      bars: 100,
      offcutLength: 400,
      kgPerM: 0.56,
      governing: "Gobierna el despiece: 1 pieza por varilla",
      materials: [{ key: "acero-3-8", quantity: 100 }],
    });
    expect(values.weightKg).toBeCloseTo(504);
    expect(values.netWeightKg).toBeCloseTo(280);
  });

  it("aplica desperdicio si la longitud requiere más varillas que el despiece", () => {
    const result = calculateSteel({ ...input, bar: "1/2", pieces: 3 });
    expect(result.values).toMatchObject({
      piecesPerBar: 3,
      barsByLength: 2,
      barsByCut: 1,
      bars: 2,
      governing: "Gobierna la longitud con desperdicio",
    });
    expect(result.values.weightKg).toBeCloseTo(17.82);
  });

  it("reconoce un corte exacto de 0.3 m y un pedido exacto de 9 m", () => {
    const result = calculateSteel({ ...input, pieceLength: 0.3, pieces: 30, wastePercent: 0 });
    expect(result.values).toMatchObject({
      piecesPerBar: 30,
      barsByLength: 1,
      bars: 1,
      offcutLength: 0,
    });
  });

  it("usa la longitud y advierte sobre traslapes en piezas mayores de 9 m", () => {
    const result = calculateSteel({ ...input, pieceLength: 12, pieces: 2 });
    expect(result.ok).toBe(true);
    expect(result.values).toMatchObject({
      bars: 3,
      piecesPerBar: null,
      barsByCut: null,
      offcutLength: 3,
    });
    expect(result.warnings[0]).toBe(
      "Piezas mayores de 9 m requieren empalmes por traslape, no incluidos en el metrado.",
    );
  });

  it.each([
    { pieceLength: 0 },
    { pieceLength: Infinity },
    { pieces: 2.5 },
    { pieces: 0 },
    { wastePercent: -1 },
    { wastePercent: 51 },
  ])("rechaza entradas inválidas %j", (patch) =>
    expect(calculateSteel({ ...input, ...patch }).ok).toBe(false),
  );
});
