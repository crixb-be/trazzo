import { describe, expect, it } from "vitest";
import { Workbook } from "exceljs";
import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import { PARTIDAS } from "@/data/partidas";
import { MATERIALS } from "@/data/seed-rne";
import { computeBudget } from "@/lib/calculators/budget";
import { recipePart, roomPartTakeoffs } from "@/lib/calculators/room";
import {
  budgetColumns,
  budgetLineCells,
  budgetMaterialRows,
  buildBudgetExcel,
  csvCells,
} from "./budget-export";

const wallKey = "[Albañilería] Muro de ladrillo";
const rows = roomPartTakeoffs(
  recipePart(
    PARTIDAS.find(({ id }) => id === "muro")!,
    10,
  ),
  MATERIALS,
).map((row, index) => ({ ...row, id: "t" + index }));
const result = computeBudget(rows, {
  ...DEFAULT_BUDGET_SETTINGS,
  items: {
    [wallKey]: {
      metrado: 10,
      unit: "m²",
      yieldPerDay: 10,
      crew: { operario: 1, oficial: 0, peon: 0.5 },
      equipmentPen: 0,
    },
  },
});

describe("exportación de presupuesto", () => {
  it("exporta una partida de muro de 10 m² y el detalle de materiales a Excel", async () => {
    const bytes = await buildBudgetExcel(result);
    const workbook = new Workbook();
    await workbook.xlsx.load(bytes.buffer);

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Presupuesto",
      "Cronograma",
      "Materiales de la partida",
    ]);
    const budget = workbook.getWorksheet("Presupuesto")!;
    expect(budget.getRow(2).values).toEqual([, ...budgetLineCells(result.lines[0])]);
    expect(budget.getCell("I2").value).toBe(result.totals.direct);
    expect(budget.getCell("I2").numFmt).toBe('"S/ "#,##0.00');
    expect(budget.getCell("B13").value).toBe(result.totals.total);

    const materials = workbook.getWorksheet("Materiales de la partida")!;
    expect(materials.rowCount).toBe(4);
    expect(materials.getCell("A4").value).toBe("Muro de ladrillo");
    expect(materials.getCell("C4").value).toBe("Arena gruesa");
    expect(materials.getCell("F4").value).toBe(rows[2].subtotalPen);

    const schedule = workbook.getWorksheet("Cronograma")!;
    expect(schedule.getCell("B3").value).toBe(result.totals.direct);
    expect(schedule.getCell("D3").value).toBe(1);
    expect(schedule.getCell("D3").numFmt).toBe("0.00%");
  });

  it("exporta una fila APU para el muro y tres filas de materiales a CSV", () => {
    const csv = csvCells([
      budgetColumns.map(({ header }) => header),
      ...result.lines.map(budgetLineCells),
    ]);
    expect(csv.split("\r\n")).toHaveLength(2);
    expect(csv).toContain('"Muro de ladrillo";"Albañilería";"10.00";"m²"');
    expect(budgetMaterialRows(result).map((row) => row[2])).toEqual([
      "Ladrillo King Kong 18 huecos",
      "Cemento Portland tipo I",
      "Arena gruesa",
    ]);
  });

  it("exporta celdas vacías cuando falta el metrado", () => {
    const { lines } = computeBudget(rows);
    expect(budgetLineCells(lines[0]).slice(2, 9)).toEqual([
      null,
      "m²",
      null,
      null,
      null,
      null,
      lines[0].partial,
    ]);
  });

  it("genera CSV con BOM, importes a dos decimales y texto de usuario escapado", () => {
    expect(
      csvCells([
        ["Partida", "Monto"],
        ["=1+1", 5.1],
        ['Muro "A"', null],
      ]),
    ).toBe('\uFEFF"Partida";"Monto"\r\n"\'=1+1";"5.10"\r\n"Muro ""A""";""');
  });
});
