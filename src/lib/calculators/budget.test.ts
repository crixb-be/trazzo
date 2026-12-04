import { describe, expect, it } from "vitest";
import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import { PARTIDAS } from "@/data/partidas";
import { MATERIALS } from "@/data/seed-rne";
import type { BudgetItem } from "@/lib/offline/db";
import { computeBudget } from "./budget";
import { recipePart, roomPartTakeoffs } from "./room";

const baseLine = {
  id: "t1",
  partName: "Partida",
  materialCode: "material",
  total: 10,
  subtotalPen: 100,
  unitPricePen: 20,
};

const wallKey = "[Albañilería] Muro de ladrillo";
const wallTakeoffs = roomPartTakeoffs(
  recipePart(
    PARTIDAS.find(({ id }) => id === "muro")!,
    10,
  ),
  MATERIALS,
).map((takeoff, index) => ({ ...takeoff, id: "wall-" + index }));

const apu: BudgetItem = {
  yieldPerDay: 10,
  crew: { operario: 1, oficial: 0, peon: 0.5 },
  equipmentPen: 2.5,
};

describe("presupuesto de obra", () => {
  it("calcula APU, costo directo, GG, utilidad, IGV y ratio techado", () => {
    const result = computeBudget(
      [baseLine],
      { ...DEFAULT_BUDGET_SETTINGS, items: { t1: apu } },
      80,
    );
    expect(result.lines[0]).toMatchObject({
      metrado: 10,
      materialUnit: 10,
      laborUnit: 13,
      toolsUnit: 0.39,
      equipmentUnit: 2.5,
      equipmentAndToolsUnit: 2.89,
      unitTotal: 25.89,
      partial: 258.9,
    });
    expect(result.totals).toEqual({
      materials: 100,
      labor: 130,
      equipment: 28.9,
      direct: 258.9,
      overhead: 25.89,
      profit: 20.71,
      subtotal: 305.5,
      igv: 54.99,
      total: 360.49,
      costPerSquareMeter: 4.51,
    });
  });

  it.each([0, -1, NaN, Infinity])(
    "protege mano de obra y herramientas con rendimiento %s",
    (yieldPerDay) => {
      const { lines, totals } = computeBudget(
        [baseLine],
        { ...DEFAULT_BUDGET_SETTINGS, igv: false, items: { t1: { ...apu, yieldPerDay } } },
        0,
      );
      expect(lines[0]).toMatchObject({
        laborUnit: 0,
        toolsUnit: 0,
        equipmentUnit: 2.5,
        partial: 125,
      });
      expect(totals).toMatchObject({ labor: 0, igv: 0, total: 147.5, costPerSquareMeter: null });
    },
  );

  it("usa el precio unitario si falta un subtotal usable y conserva la cantidad cero", () => {
    const { lines } = computeBudget([
      { ...baseLine, subtotalPen: NaN },
      { ...baseLine, id: "t2", total: 0 },
      { ...baseLine, id: "t3", subtotalPen: 0 },
    ]);
    expect(lines.map(({ materialUnit, partial }) => [materialUnit, partial])).toEqual([
      [20, 200],
      [null, 100],
      [0, 0],
    ]);
  });

  it("redondea los importes a dos decimales y reconcilia los componentes con el parcial", () => {
    const result = computeBudget([{ ...baseLine, total: 1, subtotalPen: 0.01 }], {
      ...DEFAULT_BUDGET_SETTINGS,
      toolsPct: 0,
      wages: { operario: 1, oficial: 0, peon: 0 },
      items: { t1: { ...apu, yieldPerDay: 200, equipmentPen: 0.005 } },
    });
    expect(result.lines[0]).toMatchObject({ unitTotal: 0.02, partial: 0.02 });
    expect(result.totals).toMatchObject({
      materials: 0.01,
      labor: 0.01,
      equipment: 0,
      direct: 0.02,
    });
  });

  it("calcula una partida de muro de ladrillo de 10 m² con todos sus materiales", () => {
    const materials = wallTakeoffs.reduce((sum, row) => sum + row.subtotalPen, 0);
    const { lines, totals, schedule } = computeBudget(wallTakeoffs, {
      ...DEFAULT_BUDGET_SETTINGS,
      items: { [wallKey]: { ...apu, metrado: 10, unit: "m²" } },
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      key: wallKey,
      name: "Muro de ladrillo",
      chapter: "Albañilería",
      metrado: 10,
      unit: "m²",
      materialUnit: Number((materials / 10).toFixed(2)),
      laborUnit: 13,
      equipmentAndToolsUnit: 2.89,
      unitTotal: Number(((materials + 158.9) / 10).toFixed(2)),
      durationWeeks: 1,
    });
    expect(lines[0].materials.map(({ code, cost }) => [code, cost])).toEqual(
      wallTakeoffs.map(({ materialCode, subtotalPen }) => [materialCode, subtotalPen]),
    );
    expect(totals.materials).toBeCloseTo(materials, 2);
    expect(totals.labor).toBe(130);
    expect(totals.equipment).toBe(28.9);
    expect(totals.direct).toBeCloseTo(materials + 158.9, 2);
    expect(schedule[0].amount).toBe(totals.direct);
  });

  it.each([undefined, 0])("deja pendiente una receta con metrado %s", (metrado) => {
    const { lines, totals } = computeBudget(wallTakeoffs, {
      ...DEFAULT_BUDGET_SETTINGS,
      items: {
        [wallTakeoffs[0].id]: { ...apu, yieldPerDay: 390, equipmentPen: 2 },
        ...(metrado === undefined ? {} : { [wallKey]: { ...apu, metrado } }),
      },
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      unit: "m²",
      metrado: null,
      materialUnit: null,
      laborUnit: null,
      unitTotal: null,
    });
    expect(lines[0].partial).toBe(totals.materials);
    expect(totals.labor).toBe(0);
    expect(totals.equipment).toBe(0);
  });

  it("acumula materiales repetidos y mantiene independientes las filas sin formato de receta", () => {
    const extra = { ...wallTakeoffs[0], id: "second-wall" };
    const name = "Muro de ladrillo · Ladrillo";
    const { lines } = computeBudget(
      [...wallTakeoffs, extra, { ...extra, id: "standalone", partName: name }],
      { ...DEFAULT_BUDGET_SETTINGS, items: { [wallKey]: { ...apu, metrado: 20, unit: "m²" } } },
    );
    expect(lines).toHaveLength(2);
    expect(lines[0].materials).toHaveLength(3);
    expect(lines[0].materials[0]).toMatchObject({
      code: extra.materialCode,
      quantity: extra.total * 2,
      cost: extra.subtotalPen * 2,
    });
    expect(lines[1]).toMatchObject({ key: "standalone", name, metrado: extra.total, unit: "und" });
  });

  it.each([
    ["Muro de ladrillo", "m²", 10],
    ["Tarrajeo", "m²", 15],
    ["Falso piso / contrapiso (e = 5 cm)", "m²", 60],
    ["Losa aligerada", "m²", 15],
    ["Concreto", "m³", 12],
    ["Pintura", "m²", 40],
    ["Cerámico", "m²", 12],
    ["Porcelanato", "m²", 10],
    ["Acero de refuerzo", "kg", 250],
  ])("usa el rendimiento de %s en %s por día", (name, unit, yieldPerDay) => {
    const { lines } = computeBudget([{ ...baseLine, partName: `[Capítulo] ${name} · Insumo` }]);
    expect(lines[0]).toMatchObject({ unit, apu: { yieldPerDay } });
  });

  it("calcula un presupuesto vacío", () => {
    expect(computeBudget([])).toMatchObject({
      lines: [],
      schedule: [],
      totals: { total: 0, costPerSquareMeter: null },
    });
  });
});

describe("cronograma valorizado", () => {
  it("agrupa por capítulos en secuencia y usa la duración de la partida más larga del capítulo", () => {
    const line = { ...baseLine, materialCode: "concreto-premezclado-fc210", total: 134 };
    const { lines } = computeBudget([
      { ...line, id: "acabado", partName: "[Acabados] Piso" },
      { ...line, id: "losa", partName: "[Estructuras] Losa" },
      { ...line, id: "viga", partName: "[Estructuras] Viga", total: 60 },
    ]);
    expect(lines.map(({ startWeek, durationWeeks }) => [startWeek, durationWeeks])).toEqual([
      [4, 3],
      [1, 3],
      [1, 1],
    ]);
  });

  it("reparte el parcial por semanas, suma traslapes y conserva cada céntimo", () => {
    const items = {
      t1: { ...apu, yieldPerDay: 0, equipmentPen: 0, startWeek: 4, durationWeeks: 3 },
      t2: { ...apu, yieldPerDay: 0, equipmentPen: 0, startWeek: 5, durationWeeks: 5 },
    };
    const result = computeBudget(
      [
        { ...baseLine, subtotalPen: 100 },
        { ...baseLine, id: "t2", subtotalPen: 10.01 },
      ],
      { ...DEFAULT_BUDGET_SETTINGS, items },
    );
    expect(result.schedule).toEqual([
      { month: 1, amount: 33.33, accumulated: 33.33, accumulatedPct: 30.3, monthPct: 30.3 },
      { month: 2, amount: 74.68, accumulated: 108.01, accumulatedPct: 98.18, monthPct: 67.88 },
      { month: 3, amount: 2, accumulated: 110.01, accumulatedPct: 100, monthPct: 1.82 },
    ]);
    expect(result.schedule.at(-1)?.accumulated).toBe(result.totals.direct);
  });

  it("incluye meses sin actividad y calcula el porcentaje cero si no hay monto", () => {
    const { schedule } = computeBudget([{ ...baseLine, subtotalPen: 0 }], {
      ...DEFAULT_BUDGET_SETTINGS,
      items: { t1: { ...apu, yieldPerDay: 0, equipmentPen: 0, startWeek: 9 } },
    });
    expect(
      schedule.map(({ month, amount, accumulatedPct }) => [month, amount, accumulatedPct]),
    ).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [3, 0, 0],
    ]);
  });
});
