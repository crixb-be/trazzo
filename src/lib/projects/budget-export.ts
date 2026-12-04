import { budgetSummaryRows, type BudgetLine, type BudgetResult } from "@/lib/calculators/budget";

type ExportValue = string | number | null;
const pen = '"S/ "#,##0.00';
const decimal = "#,##0.00";
const percent = "0.00%";

export const budgetColumns = [
  { header: "Partida", width: 40 },
  { header: "Capítulo", width: 22 },
  { header: "Metrado", width: 15, numFmt: decimal },
  { header: "Unidad", width: 10 },
  { header: "Materiales / und. (S/)", width: 23, numFmt: pen },
  { header: "Mano de obra / und. (S/)", width: 26, numFmt: pen },
  { header: "Equipo y herr. / und. (S/)", width: 26, numFmt: pen },
  { header: "Precio unitario (S/)", width: 23, numFmt: pen },
  { header: "Parcial (S/)", width: 17, numFmt: pen },
  { header: "Rendimiento (und./día)", width: 24, numFmt: decimal },
  { header: "Operario", width: 12, numFmt: decimal },
  { header: "Oficial", width: 12, numFmt: decimal },
  { header: "Peón", width: 12, numFmt: decimal },
  { header: "Semana de inicio", width: 19 },
  { header: "Duración (semanas)", width: 21 },
];

export function budgetLineCells(line: BudgetLine): ExportValue[] {
  return [
    line.name,
    line.chapter,
    line.metrado,
    line.unit,
    line.materialUnit,
    line.laborUnit,
    line.equipmentAndToolsUnit,
    line.unitTotal,
    line.partial,
    line.apu.yieldPerDay,
    line.apu.crew.operario,
    line.apu.crew.oficial,
    line.apu.crew.peon,
    line.startWeek,
    line.durationWeeks,
  ];
}

export const budgetMaterialsTitle = "Materiales de la partida";
export const budgetMaterialColumns = [
  { header: "Partida", width: 40 },
  { header: "Capítulo", width: 22 },
  { header: "Material", width: 36 },
  { header: "Cantidad", width: 15, numFmt: decimal },
  { header: "Unidad", width: 10 },
  { header: "Importe (S/)", width: 17, numFmt: pen },
];

type BudgetMaterialRow = [
  partida: string,
  chapter: string,
  material: string,
  quantity: number,
  unit: string,
  cost: number,
];

export function budgetMaterialRows(result: BudgetResult): BudgetMaterialRow[] {
  return result.lines.flatMap((line) =>
    line.materials.map<BudgetMaterialRow>(({ name, quantity, unit, cost }) => [
      line.name,
      line.chapter,
      name,
      quantity,
      unit,
      cost,
    ]),
  );
}

export const scheduleHeaders = ["Mes", "Valorización (S/)", "Acumulado (S/)", "Acumulado (%)"];
export const scheduleNote = "Costo directo por mes de cuatro semanas.";

export function csvCells(rows: readonly ExportValue[][]): string {
  const escape = (value: ExportValue): string => {
    const raw = value === null ? "" : typeof value === "number" ? value.toFixed(2) : value;
    const text = typeof value === "string" && /^\s*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + rows.map((row) => row.map(escape).join(";")).join("\r\n");
}

export async function buildBudgetExcel(result: BudgetResult): Promise<Uint8Array<ArrayBuffer>> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const budget = workbook.addWorksheet("Presupuesto", { views: [{ state: "frozen", ySplit: 1 }] });
  const schedule = workbook.addWorksheet("Cronograma", { views: [{ state: "frozen", ySplit: 2 }] });
  const materials = workbook.addWorksheet(budgetMaterialsTitle, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  budget.columns = budgetColumns.map(({ numFmt, ...column }) => ({ ...column, style: { numFmt } }));
  budget.getRow(1).font = { bold: true };
  budget.addRows(result.lines.map(budgetLineCells));

  materials.columns = budgetMaterialColumns.map(({ numFmt, ...column }) => ({
    ...column,
    style: { numFmt },
  }));
  materials.getRow(1).font = { bold: true };
  materials.addRows(budgetMaterialRows(result));

  budget.addRow([]);
  budget.addRow(["Resumen del presupuesto"]).font = { bold: true };
  for (const [label, amount] of budgetSummaryRows(result.totals)) {
    const row = budget.addRow([label, amount]);
    row.getCell(2).numFmt = pen;
    if (label === "Total") row.font = { bold: true };
  }

  schedule.columns = [
    { width: 13 },
    { width: 23, style: { numFmt: pen } },
    { width: 23, style: { numFmt: pen } },
    { width: 21, style: { numFmt: percent } },
  ];
  schedule.mergeCells("A1:D1");
  schedule.getCell("A1").value = scheduleNote;
  schedule.addRow(scheduleHeaders).font = { bold: true };
  for (const period of result.schedule) {
    schedule.addRow([period.month, period.amount, period.accumulated, period.accumulatedPct / 100]);
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
