import { Workbook } from "exceljs";
import { describe, expect, it } from "vitest";
import { MATERIALS } from "@/data/seed-rne";
import { computeTakeoffLine } from "@/lib/calculators/takeoff";
import { buildMetradoExcel, buildMetradoSheetModel, effectiveYield, metradoFileName } from "./metrado-export";

type ModelInput = Parameters<typeof buildMetradoSheetModel>[0];
type Measurement = ModelInput["takeoffs"][number];
const AREA = {
  code: "area",
  name: "Piso cerámico",
  category: "Acabados",
  unit: "m2",
  yield_factor: 1,
  default_waste_pct: 0,
  ref_price_pen: 10,
  notes: "",
};
const VOLUME = { ...AREA, code: "volumen", name: "Concreto", unit: "m3" };
const BRICK = MATERIALS.find(({ code }) => code === "ladrillo-king-kong-18")!;

function measurement(overrides: Partial<Measurement> = {}): Measurement {
  return {
    id: "medicion-1",
    partName: "Piso",
    materialCode: AREA.code,
    length: 2,
    width: 3,
    height: 4,
    quantity: 6,
    wastePct: 0,
    // Fila ingresada a mano: el total guardado (con rendimiento) difiere de la cantidad base.
    total: -1,
    ...overrides,
  };
}

function model(takeoffs: Measurement[], overrides: Partial<ModelInput> = {}) {
  return buildMetradoSheetModel({
    project: { name: "Obra Grau", location: "Callao" },
    takeoffs,
    materials: [AREA, VOLUME, BRICK],
    date: new Date(2026, 11, 11, 12),
    ...overrides,
  });
}

describe("modelo de la hoja de metrados", () => {
  it.each(["dosificacion", "materiales", "receta"] as const)(
    "usa el rendimiento unitario para filas de %s incluso con dimensiones o merma",
    (source) => {
      const row = measurement({ total: 7, wastePct: 5, source });
      expect(effectiveYield(row, 37)).toBe(1);
      expect(effectiveYield({ ...row, source: undefined }, 37)).toBe(37);
    },
  );

  it("coloca la carátula y encabezados en las seis primeras filas", () => {
    const { rows } = model([measurement()]);
    expect(rows.slice(0, 6).map(({ cells }) => cells)).toEqual([
      ["HOJA DE METRADOS"],
      ["Proyecto: Obra Grau"],
      ["Ubicación: Callao"],
      ["Fecha: 11/12/2026"],
      [],
      [
        "Ítem",
        "Descripción de partida",
        "N.º de veces",
        "Largo (m)",
        "Ancho (m)",
        "Alto (m)",
        "Parcial",
        "Total",
        "Unidad",
      ],
    ]);
    expect(model([], { project: { name: "Obra" } }).rows[2].cells).toEqual([
      "Ubicación: Sin ubicación",
    ]);
    expect(rows.slice(-3).map(({ kind }) => kind)).toEqual(["text", "note", "note"]);
    expect(rows.at(-1)?.cells).toEqual(["Generado con TRAZZO · valores referenciales."]);
  });

  it("mantiene el orden de capítulos y partidas, y separa grupos por merma y material", () => {
    const area = measurement();
    const { rows } = model(
      [
        measurement({ partName: "[Estructuras] Losa · Concreto", materialCode: VOLUME.code }),
        area,
        measurement({ partName: "[Acabados] Piso · Piso cerámico", length: 0, width: 0 }),
        measurement({ ...area, wastePct: 5 }),
        measurement({ ...area, materialCode: "otro-piso" }),
        measurement({ partName: "[Estructuras] Viga · Concreto", materialCode: VOLUME.code }),
      ],
      { materials: [AREA, VOLUME, { ...AREA, code: "otro-piso" }] },
    );

    expect(
      rows
        .filter(({ kind }) => kind === "chapter" || kind === "partida")
        .map(({ cells }) => cells.slice(0, 2)),
    ).toEqual([
      ["01", "ESTRUCTURAS"],
      ["01.01", "Losa · Concreto"],
      ["01.02", "Viga · Concreto"],
      ["02", "PARTIDAS GENERALES"],
      ["02.01", "Piso · Piso cerámico"],
      ["02.02", "Piso · Piso cerámico"],
      ["02.03", "Piso · Piso cerámico"],
      ["03", "ACABADOS"],
      ["03.01", "Piso · Piso cerámico"],
    ]);
  });

  it("agrupa las mediciones en m² e ignora el alto", () => {
    const { rows } = model([measurement(), measurement({ id: "medicion-2", width: 4 })]);
    expect(rows[6].cells).toEqual(["01", "PARTIDAS GENERALES"]);
    expect(rows[7].cells).toEqual([
      "01.01",
      "Piso · Piso cerámico",
      null,
      null,
      null,
      null,
      null,
      { formula: "SUM(G9:G10)", result: 14 },
      "m²",
    ]);
    expect(rows[8].cells).toEqual([
      null,
      "Medición 1",
      1,
      2,
      3,
      null,
      { formula: "PRODUCT(C9:F9)", result: 6 },
    ]);
    expect(rows[9].cells).toEqual([
      null,
      "Medición 2",
      1,
      2,
      4,
      null,
      { formula: "PRODUCT(C10:F10)", result: 8 },
    ]);
  });

  it("multiplica las tres dimensiones en m³ y usa cantidad cuando faltan medidas", () => {
    const { rows } = model([
      measurement({ materialCode: VOLUME.code }),
      measurement({ materialCode: VOLUME.code, length: 0, width: 0, height: 0, quantity: 1.25 }),
    ]);
    expect(rows[7].cells.slice(7)).toEqual([{ formula: "SUM(G9:G10)", result: 25.25 }, "m³"]);
    expect(rows[8].cells.slice(2)).toEqual([1, 2, 3, 4, { formula: "PRODUCT(C9:F9)", result: 24 }]);
    expect(rows[9].cells.slice(2)).toEqual([
      1.25,
      null,
      null,
      null,
      { formula: "PRODUCT(C10:F10)", result: 1.25 },
    ]);
  });

  it("usa cantidad en unidades de conteo y aplica rendimiento, merma y redondeo al grupo", () => {
    const brick = measurement({
      materialCode: BRICK.code,
      partName: "Muro · " + BRICK.name,
      quantity: 1.5,
      wastePct: 7,
    });
    const { rows } = model([brick, { ...brick, id: "medicion-2", quantity: 2 }]);
    const computed = computeTakeoffLine({
      unit: BRICK.unit,
      quantity: 3.5,
      wastePct: 7,
      yieldFactor: BRICK.yield_factor,
      unitPrice: 0,
    });
    expect(rows[7].cells[1]).toBe(brick.partName);
    expect(rows[7].cells.slice(7)).toEqual([
      { formula: "ROUNDUP(SUM(G9:G10)*39*(1+7%),0)", result: computed.values.total },
      "und",
    ]);
    expect(rows[8].cells.slice(2)).toEqual([
      1.5,
      null,
      null,
      null,
      { formula: "PRODUCT(C9:F9)", result: 1.5 },
    ]);
  });

  it("no vuelve a aplicar el rendimiento a cantidades enviadas desde calculadoras o recetas", () => {
    const imported = measurement({
      materialCode: BRICK.code,
      partName: "[Albañilería] Muro de ladrillo · " + BRICK.name,
      length: 0,
      width: 0,
      height: 0,
      quantity: 412,
      total: 412,
    });
    const { rows } = model([imported]);
    expect(rows[7].cells.slice(7)).toEqual([
      { formula: "ROUNDUP(SUM(G9:G9),0)", result: 412 },
      "und",
    ]);
    expect(rows[8].cells.slice(2)).toEqual([
      412,
      null,
      null,
      null,
      { formula: "PRODUCT(C9:F9)", result: 412 },
    ]);
  });

  it("separa en partidas distintas las filas medidas y las importadas del mismo material", () => {
    const manual = measurement({
      materialCode: BRICK.code,
      partName: "Muro · " + BRICK.name,
      length: 0,
      width: 0,
      height: 0,
      quantity: 2,
      total: 84,
    });
    const imported = { ...manual, id: "medicion-2", quantity: 50, total: 50 };
    const partidas = model([manual, imported]).rows.filter(({ kind }) => kind === "partida");
    expect(partidas.map(({ cells }) => cells[7])).toEqual([
      { formula: "ROUNDUP(SUM(G9:G9)*39,0)", result: 78 },
      { formula: "ROUNDUP(SUM(G11:G11),0)", result: 50 },
    ]);
  });

  it("omite los factores neutros y escribe literales decimales con punto", () => {
    const check = (yieldFactor: number, wastePct: number) =>
      model([measurement({ wastePct })], { materials: [{ ...AREA, yield_factor: yieldFactor }] })
        .rows[7].cells[7];
    expect(check(1, 2.5)).toEqual({ formula: "SUM(G9:G9)*(1+2.5%)", result: 6 * 1.025 });
    expect(check(0.0000001, 0)).toEqual({ formula: "SUM(G9:G9)*0.0000001", result: 6 * 1e-7 });
  });

  it("usa el código y la unidad und si no se conoce el material", () => {
    const { rows } = model([measurement({ materialCode: "sin-catalogo", quantity: 2.1 })]);
    expect(rows[7].cells[1]).toBe("Piso · sin-catalogo");
    expect(rows[7].cells.slice(7)).toEqual([
      { formula: "ROUNDUP(SUM(G9:G9),0)", result: 3 },
      "und",
    ]);
    expect(rows[8].cells[1]).toBe("Medición");
  });

  it("crea un nombre de archivo sin tildes, con un nombre de reserva", () => {
    expect(metradoFileName("  Edificación Nº 2 / Jesús María  ")).toBe(
      "edificacion-n-2-jesus-maria-metrados.xlsx",
    );
    expect(metradoFileName("###")).toBe("proyecto-metrados.xlsx");
  });
});

describe("archivo Excel de metrados", () => {
  it("conserva el título combinado, panel congelado, formatos y fórmulas con resultados", async () => {
    const bytes = await buildMetradoExcel(model([measurement()]));
    const workbook = new Workbook();
    await workbook.xlsx.load(bytes.buffer);
    const sheet = workbook.getWorksheet("Metrados")!;

    expect(sheet.getCell("A1").value).toBe("HOJA DE METRADOS");
    expect(sheet.getCell("I1").master.address).toBe("A1");
    expect(sheet.getCell("A1").font.bold).toBe(true);
    expect(sheet.getCell("A6").border.bottom?.style).toBe("thin");
    expect(sheet.views[0]).toMatchObject({ state: "frozen", ySplit: 6 });
    expect(sheet.pageSetup).toMatchObject({ orientation: "landscape", fitToWidth: 1 });
    expect(sheet.getCell("C9").numFmt).toBe("0.##");
    expect(sheet.getCell("D9").numFmt).toBe("0.00");
    expect(sheet.getCell("F9").value).toBeNull();
    expect(sheet.getCell("G9").numFmt).toBe("#,##0.00");
    expect(sheet.getCell("G9").formula).toBe("PRODUCT(C9:F9)");
    expect(sheet.getCell("G9").result).toBe(6);
    expect(sheet.getCell("H8").formula).toBe("SUM(G9:G9)");
    expect(sheet.getCell("H8").result).toBe(6);
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.formula) expect(cell.formula).not.toMatch(/PRODUCTO|SUMA/);
      }),
    );
  });
});
