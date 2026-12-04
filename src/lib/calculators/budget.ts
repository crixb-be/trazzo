import { DEFAULT_BUDGET_SETTINGS, defaultBudgetItem } from "@/data/apu-defaults";
import { MATERIALS, type Material } from "@/data/seed-rne";
import type { ProjectBudget, Takeoff } from "@/lib/offline/db";
import { budgetPartida, MAX_SCHEDULE_WEEK, migrateBudgetItems } from "@/lib/projects/budget-schema";
import { shoppingList } from "./takeoff";

type BudgetTakeoff = Pick<
  Takeoff,
  "id" | "partName" | "materialCode" | "total" | "subtotalPen" | "unitPricePen"
>;

const nonNegative = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
const cents = (value: number) => Math.round((value + Number.EPSILON * Math.max(1, value)) * 100);
const money = (value: number) => cents(value) / 100;

function optionalWeek(value: number | undefined) {
  return value !== undefined && Number.isInteger(value) && value >= 1 && value <= MAX_SCHEDULE_WEEK
    ? value
    : undefined;
}

type Partida = ReturnType<typeof budgetPartida> & { takeoffs: BudgetTakeoff[] };
type BudgetMaterial = Pick<Material, "code" | "name" | "unit">;
type Budget = Pick<ProjectBudget, keyof typeof DEFAULT_BUDGET_SETTINGS | "items">;

function computeBudgetLine(
  partida: Partida,
  catalog: ReadonlyMap<string, BudgetMaterial>,
  settings: typeof DEFAULT_BUDGET_SETTINGS,
  items: ProjectBudget["items"],
) {
  const { key, name, grouped, takeoffs } = partida;
  const first = takeoffs[0];
  const material = catalog.get(first.materialCode);
  const defaults = defaultBudgetItem(partida, first.materialCode, material?.unit);
  const saved = Object.hasOwn(items, key) ? items[key] : undefined;
  const apu = { ...defaults, ...saved };
  const unit = saved?.unit ?? defaults.unit ?? "und.";
  const metrado = grouped
    ? nonNegative(apu.metrado) || null
    : nonNegative(apu.metrado ?? first.total);
  const quantity = metrado ?? 0;

  const names = new Map<string, string>();
  const materialCosts = takeoffs.map((takeoff) => {
    const source = budgetPartida(takeoff);
    if (source.grouped) names.set(takeoff.materialCode, source.materialName);
    const total = nonNegative(takeoff.total);
    const subtotalPen =
      !grouped && !Number.isFinite(takeoff.subtotalPen)
        ? total * nonNegative(takeoff.unitPricePen)
        : nonNegative(takeoff.subtotalPen);
    return { materialCode: takeoff.materialCode, total, subtotalPen };
  });
  const materials = shoppingList(materialCosts).map(({ code, quantity, cost }) => ({
    code,
    quantity,
    cost,
    name: catalog.get(code)?.name ?? names.get(code) ?? code,
    unit: catalog.get(code)?.unit ?? "",
  }));
  const materialsTotal = materialCosts.reduce((sum, { subtotalPen }) => sum + subtotalPen, 0);
  const dailyLabor =
    nonNegative(apu.crew.operario) * nonNegative(settings.wages.operario) +
    nonNegative(apu.crew.oficial) * nonNegative(settings.wages.oficial) +
    nonNegative(apu.crew.peon) * nonNegative(settings.wages.peon);
  const yieldPerDay = nonNegative(apu.yieldPerDay);
  const labor =
    quantity > 0 && yieldPerDay > 0 ? nonNegative((quantity * dailyLabor) / yieldPerDay) : 0;
  const tools = labor * (nonNegative(settings.toolsPct) / 100);
  const equipment = quantity * nonNegative(apu.equipmentPen);
  const partial = materialsTotal + labor + tools + equipment;
  const perUnit = (amount: number) => (quantity > 0 ? money(amount / quantity) : null);
  const materialsCents = cents(materialsTotal);
  const materialsAndLaborCents = cents(materialsTotal + labor);
  const partialCents = cents(partial);
  return {
    key,
    name,
    grouped,
    metrado,
    unit,
    apu,
    materials,
    chapter: apu.chapter?.trim() || defaults.chapter || "Sin capítulo",
    materialsTotal: materialsCents / 100,
    materialUnit: perUnit(materialsTotal),
    laborUnit: perUnit(labor),
    toolsUnit: perUnit(tools),
    equipmentUnit: perUnit(equipment),
    equipmentAndToolsUnit: perUnit(equipment + tools),
    unitTotal: perUnit(partial),
    materialsCents,
    laborCents: materialsAndLaborCents - materialsCents,
    equipmentCents: partialCents - materialsAndLaborCents,
    partialCents,
    partial: partialCents / 100,
    durationWeeks:
      optionalWeek(apu.durationWeeks) ??
      (yieldPerDay > 0
        ? Math.min(MAX_SCHEDULE_WEEK, Math.max(1, Math.ceil(quantity / (yieldPerDay * 5))))
        : 1),
    startWeek: optionalWeek(apu.startWeek) ?? 1,
  };
}

export type BudgetLine = ReturnType<typeof computeBudgetLine>;

const chapterOrder = [
  "Preliminares",
  "Movimiento de tierras",
  "Cimentaciones",
  "Estructuras",
  "Albañilería",
  "Instalaciones",
  "Revestimientos",
  "Pisos",
  "Acabados",
];
function chapterPriority(name: string) {
  const order = chapterOrder.indexOf(name);
  return order === -1 ? chapterOrder.length : order;
}

function assignChapterWeeks(lines: BudgetLine[]) {
  const chapters = new Map<string, BudgetLine[]>();
  for (const line of lines) {
    const chapter = chapters.get(line.chapter) ?? [];
    chapter.push(line);
    chapters.set(line.chapter, chapter);
  }
  const ordered = [...chapters].sort(([a], [b]) => chapterPriority(a) - chapterPriority(b));
  let chapterStart = 1;
  for (const [, chapter] of ordered) {
    let nextChapterStart = chapterStart;
    for (const line of chapter) {
      line.startWeek =
        optionalWeek(line.apu.startWeek) ?? Math.min(MAX_SCHEDULE_WEEK, chapterStart);
      nextChapterStart = Math.max(nextChapterStart, line.startWeek + line.durationWeeks);
    }
    chapterStart = nextChapterStart;
  }
}

function computeValuedSchedule(
  lines: readonly Pick<BudgetLine, "startWeek" | "durationWeeks" | "partialCents">[],
) {
  const amounts: number[] = [];
  let total = 0;
  for (const { startWeek, durationWeeks, partialCents } of lines) {
    const firstMonth = Math.floor((startWeek - 1) / 4);
    const lastMonth = Math.floor((startWeek + durationWeeks - 2) / 4);
    total += partialCents;
    let allocated = 0;
    for (let month = firstMonth; month <= lastMonth; month += 1) {
      const elapsedWeeks = Math.min(durationWeeks, 4 * (month + 1) - startWeek + 1);
      // Cumulative rounding allocates every cent without changing the evenly spread weekly cost.
      const cumulative = Math.round((partialCents * elapsedWeeks) / durationWeeks);
      amounts[month] = (amounts[month] ?? 0) + cumulative - allocated;
      allocated = cumulative;
    }
  }

  let accumulated = 0;
  return Array.from(amounts, (centsForMonth, index) => {
    const amount = centsForMonth ?? 0;
    accumulated += amount;
    return {
      month: index + 1,
      amount: amount / 100,
      accumulated: accumulated / 100,
      accumulatedPct: total > 0 ? money((100 * accumulated) / total) : 0,
      monthPct: total > 0 ? money((100 * amount) / total) : 0,
    };
  });
}

export function computeBudget(
  takeoffs: readonly BudgetTakeoff[],
  budget?: Budget | null,
  builtArea?: number | null,
  materialsCatalog: readonly BudgetMaterial[] = MATERIALS,
) {
  const settings = budget ?? DEFAULT_BUDGET_SETTINGS;
  const catalog = new Map(materialsCatalog.map((material) => [material.code, material]));
  const partidas = new Map<string, Partida>();
  for (const takeoff of takeoffs) {
    const partida = budgetPartida(takeoff);
    const existing = partidas.get(partida.key);
    if (existing) existing.takeoffs.push(takeoff);
    else partidas.set(partida.key, { ...partida, takeoffs: [takeoff] });
  }
  const items = migrateBudgetItems(budget?.items ?? {}, takeoffs);
  const lines = [...partidas.values()].map((partida) =>
    computeBudgetLine(partida, catalog, settings, items),
  );
  assignChapterWeeks(lines);

  const materials = lines.reduce((sum, row) => sum + row.materialsCents, 0);
  const labor = lines.reduce((sum, row) => sum + row.laborCents, 0);
  const equipment = lines.reduce((sum, row) => sum + row.equipmentCents, 0);
  const direct = materials + labor + equipment;
  const overhead = cents((direct / 100) * (nonNegative(settings.overheadPct) / 100));
  const profit = cents((direct / 100) * (nonNegative(settings.profitPct) / 100));
  const subtotal = direct + overhead + profit;
  const igv = settings.igv ? cents((subtotal / 100) * 0.18) : 0;
  const total = (subtotal + igv) / 100;
  return {
    lines,
    schedule: computeValuedSchedule(lines),
    totals: {
      materials: materials / 100,
      labor: labor / 100,
      equipment: equipment / 100,
      direct: direct / 100,
      overhead: overhead / 100,
      profit: profit / 100,
      subtotal: subtotal / 100,
      igv: igv / 100,
      total,
      costPerSquareMeter:
        builtArea && Number.isFinite(builtArea) && builtArea > 0 ? money(total / builtArea) : null,
    },
  };
}

export type BudgetResult = ReturnType<typeof computeBudget>;

export function budgetSummaryRows(totals: BudgetResult["totals"]): [string, number | null][] {
  return [
    ["Materiales", totals.materials],
    ["Mano de obra", totals.labor],
    ["Equipos y herramientas", totals.equipment],
    ["Costo directo", totals.direct],
    ["Gastos generales", totals.overhead],
    ["Utilidad", totals.profit],
    ["Subtotal", totals.subtotal],
    ["IGV", totals.igv],
    ["Total", totals.total],
    ["S/ por m²", totals.costPerSquareMeter],
  ];
}
