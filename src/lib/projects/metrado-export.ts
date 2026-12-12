import type { Material } from "@/data/seed-rne";
import { roundsUpTakeoffUnit, takeoffTotal } from "@/lib/calculators/takeoff";
import type { Takeoff } from "@/lib/offline/db";
import { budgetPartida } from "./budget-schema";

type Measurement = Pick<
  Takeoff,
  | "id"
  | "partName"
  | "materialCode"
  | "length"
  | "width"
  | "height"
  | "quantity"
  | "wastePct"
  | "total"
>;
type Formula = { formula: string; result: number };
type SheetCell = string | number | Formula | null;
type SheetRow = {
  kind: "title" | "text" | "header" | "chapter" | "partida" | "measurement" | "note";
  cells: SheetCell[];
};
type Partida = {
  description: string;
  unit: string;
  yieldFactor: number;
  wastePct: number;
  measurements: Measurement[];
};

const columns = [
  { header: "Ítem", width: 9 },
  { header: "Descripción de partida", width: 48 },
  { header: "N.º de veces", width: 15, numFmt: "0.##" },
  { header: "Largo (m)", width: 13, numFmt: "0.00" },
  { header: "Ancho (m)", width: 13, numFmt: "0.00" },
  { header: "Alto (m)", width: 13, numFmt: "0.00" },
  { header: "Parcial", width: 15, numFmt: "#,##0.00" },
  { header: "Total", width: 15, numFmt: "#,##0.00" },
  { header: "Unidad", width: 11 },
];

const dateFormat = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/**
 * Rows sent from calculators and recipes already hold the final material quantity
 * (no measurements and total equal to quantity). Applying the catalog yield again
 * would multiply it, e.g. 4 bricks × 37 und/m². Only measured rows use the yield.
 */
export function effectiveYield(row: Measurement, catalogYield: number): number {
  const measured = row.length > 0 || row.width > 0 || row.height > 0;
  const alreadyFinal = Math.abs(row.total - row.quantity) <= 1e-9;
  return !measured && alreadyFinal ? 1 : catalogYield;
}

function groupMeasurements(takeoffs: readonly Measurement[], materials: readonly Material[]) {
  const catalog = new Map(materials.map((material) => [material.code, material]));
  const chapters = new Map<string, Map<string, Partida>>();
  for (const row of takeoffs) {
    const partida = budgetPartida(row);
    const chapter = partida.grouped ? partida.chapter : "Partidas generales";
    const material = catalog.get(row.materialCode);
    const name = material?.name ?? row.materialCode;
    const description = partida.grouped
      ? `${partida.name} · ${partida.materialName}`
      : row.partName.toLocaleLowerCase("es-PE").includes(name.toLocaleLowerCase("es-PE"))
        ? row.partName
        : `${row.partName} · ${name}`;
    const groups = chapters.get(chapter) ?? new Map<string, Partida>();
    chapters.set(chapter, groups);
    const yieldFactor = effectiveYield(row, material?.yield_factor ?? 1);
    const key = JSON.stringify([description, row.materialCode, row.wastePct, yieldFactor]);
    const group = groups.get(key) ?? {
      description,
      unit: material?.unit ?? "und",
      yieldFactor,
      wastePct: row.wastePct,
      measurements: [],
    };
    group.measurements.push(row);
    groups.set(key, group);
  }
  return chapters;
}

function measurementCells(
  { length, width, height, quantity }: Measurement,
  unit: string,
): [number, number | null, number | null, number | null] {
  if (length > 0 && width > 0) {
    if (unit === "m2") return [1, length, width, null];
    if (unit === "m3" && height > 0) return [1, length, width, height];
  }
  return [quantity, null, null, null];
}

/** Expand scientific notation without rounding the factors. */
function decimalLiteral(value: number): string {
  const [coefficient, exponent] = String(value).split("e");
  if (exponent === undefined) return coefficient;
  const [whole, fraction = ""] = coefficient.split(".");
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  if (point <= 0) return "0." + "0".repeat(-point) + digits;
  if (point >= digits.length) return digits.padEnd(point, "0");
  return digits.slice(0, point) + "." + digits.slice(point);
}

function partidaTotal(group: Partida, first: number, last: number, quantity: number): Formula {
  const { yieldFactor, wastePct, unit } = group;
  let formula = `SUM(G${first}:G${last})`;
  if (yieldFactor !== 1) formula += `*${decimalLiteral(yieldFactor)}`;
  if (wastePct !== 0) formula += `*(1+${decimalLiteral(wastePct)}%)`;
  if (roundsUpTakeoffUnit(unit)) formula = `ROUNDUP(${formula},0)`;
  return { formula, result: takeoffTotal(quantity, yieldFactor, wastePct, unit) };
}

export function buildMetradoSheetModel({
  project,
  takeoffs,
  materials,
  date,
}: {
  project: { name: string; location?: string };
  takeoffs: readonly Measurement[];
  materials: readonly Material[];
  date: Date;
}) {
  const rows: SheetRow[] = [
    { kind: "title", cells: ["HOJA DE METRADOS"] },
    { kind: "text", cells: [`Proyecto: ${project.name}`] },
    { kind: "text", cells: [`Ubicación: ${project.location || "Sin ubicación"}`] },
    { kind: "text", cells: [`Fecha: ${dateFormat.format(date)}`] },
    { kind: "text", cells: [] },
    { kind: "header", cells: columns.map(({ header }) => header) },
  ];

  let chapterIndex = 0;
  for (const [chapter, groups] of groupMeasurements(takeoffs, materials)) {
    const chapterNumber = String(++chapterIndex).padStart(2, "0");
    rows.push({ kind: "chapter", cells: [chapterNumber, chapter.toLocaleUpperCase("es-PE")] });
    let partidaIndex = 0;
    for (const group of groups.values()) {
      const { unit, measurements } = group;
      const partidaNumber = `${chapterNumber}.${String(++partidaIndex).padStart(2, "0")}`;
      const unitLabel = unit === "m2" ? "m²" : unit === "m3" ? "m³" : unit;
      const partidaRow: SheetRow = {
        kind: "partida",
        cells: [partidaNumber, group.description, null, null, null, null, null, null, unitLabel],
      };
      rows.push(partidaRow);
      const first = rows.length + 1;
      let quantity = 0;
      for (const [index, measurement] of measurements.entries()) {
        const [times, length, width, height] = measurementCells(measurement, unit);
        const result = times * (length ?? 1) * (width ?? 1) * (height ?? 1);
        quantity += result;
        const n = first + index;
        rows.push({
          kind: "measurement",
          cells: [
            null,
            measurements.length === 1 ? "Medición" : `Medición ${index + 1}`,
            times,
            length,
            width,
            height,
            { formula: `PRODUCT(C${n}:F${n})`, result },
          ],
        });
      }
      partidaRow.cells[7] = partidaTotal(group, first, rows.length, quantity);
    }
  }

  rows.push(
    { kind: "text", cells: [] },
    {
      kind: "note",
      cells: [
        "Parcial = N.º de veces × Largo × Ancho × Alto (las celdas vacías no se multiplican). Total = suma de parciales × rendimiento × (1 + merma), redondeado hacia arriba en bolsas, unidades y varillas.",
      ],
    },
    { kind: "note", cells: ["Generado con TRAZZO · valores referenciales."] },
  );

  return { name: "Metrados", columns, rows };
}

export async function buildMetradoExcel(
  model: ReturnType<typeof buildMetradoSheetModel>,
): Promise<Uint8Array<ArrayBuffer>> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.calcProperties.fullCalcOnLoad = true;
  const sheet = workbook.addWorksheet(model.name, {
    views: [{ state: "frozen", ySplit: 6 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.columns = model.columns.map(({ width, numFmt }) => ({ width, style: { numFmt } }));

  const headerBorder = { style: "thin", color: { argb: "FFD1D5DB" } } as const;
  for (const { kind, cells } of model.rows) {
    const row = sheet.addRow(cells);
    if (kind === "title" || kind === "note") sheet.mergeCells(row.number, 1, row.number, 9);
    if (kind === "title") row.getCell(1).font = { bold: true, size: 16 };
    if (kind === "chapter" || kind === "partida") row.font = { bold: true };
    if (kind === "header") {
      row.eachCell((cell) => {
        cell.font = { bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
        cell.border = {
          top: headerBorder,
          left: headerBorder,
          bottom: headerBorder,
          right: headerBorder,
        };
      });
    }
    if (kind === "note") {
      const cell = row.getCell(1);
      cell.font = { color: { argb: "FF61666E" } };
      cell.alignment = { wrapText: true, vertical: "middle" };
      if (String(cell.value).length > 100) row.height = 30;
    }
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export function metradoFileName(projectName: string): string {
  const slug = projectName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "proyecto"}-metrados.xlsx`;
}
