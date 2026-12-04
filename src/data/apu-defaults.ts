import type { BudgetCrew, BudgetItem, ProjectBudget, Takeoff } from "@/lib/offline/db";
import { chapterFor } from "@/lib/calculators/takeoff";
import { steelKg } from "@/lib/calculators/materials/quantities";
import { DEFAULT_MATERIAL_INPUT, type MaterialMode } from "./rendimientos";

export type BudgetSettings = Pick<
  ProjectBudget,
  "overheadPct" | "profitPct" | "igv" | "toolsPct" | "wages"
>;

export const DEFAULT_BUDGET_SETTINGS: BudgetSettings = {
  overheadPct: 10,
  profitPct: 8,
  igv: true,
  toolsPct: 3,
  wages: { operario: 95, oficial: 78, peon: 70 },
};

const work = (unit: string, yieldPerDay: number, chapter: string, peon = 0.5, oficial = 0) => ({
  unit,
  yieldPerDay,
  chapter,
  crew: { operario: 1, oficial, peon },
  equipmentPen: 0,
});

const tradeDefaults = {
  muro: work("m²", 10, "Albañilería"),
  tarrajeo: work("m²", 15, "Revestimientos"),
  contrapiso: work("m²", 60, "Pisos", 2, 1),
  losa: work("m²", 15, "Estructuras", 2, 1),
  concreto: work("m³", 12, "Estructuras", 3, 1),
  pintura: work("m²", 40, "Acabados"),
  ceramico: work("m²", 12, "Acabados"),
  porcelanato: work("m²", 10, "Acabados"),
  acero: work("kg", 250, "Estructuras", 1, 1),
} satisfies Record<MaterialMode, BudgetItem>;

export function recipeBudgetUnit(mode: MaterialMode): string {
  return tradeDefaults[mode].unit;
}

const recipeTypes: [RegExp, MaterialMode][] = [
  [/^muro\b/iu, "muro"],
  [/^tarrajeo\b/iu, "tarrajeo"],
  [/^(contrapiso|falso piso)\b/iu, "contrapiso"],
  [/^(losa|cubierta)\b/iu, "losa"],
  [/^concreto\b/iu, "concreto"],
  [/^pintura\b/iu, "pintura"],
  [/^(cerámico|acabado de piso)\b/iu, "ceramico"],
  [/^porcelanato\b/iu, "porcelanato"],
  [/^acero\b/iu, "acero"],
];

// Standalone rows still use the catalog unit and the equivalent daily output in that unit.
const standaloneMaterials: Record<string, [MaterialMode, number?]> = {
  "ladrillo-king-kong-18": ["muro", 39],
  "ladrillo-pandereta": ["muro", 35],
  "ladrillo-techo-15": ["losa", 8.33],
  "concreto-premezclado-fc210": ["concreto"],
  "acero-3-8": ["acero", 1 / steelKg(9.525, 9, 1)],
  "acero-1-2": ["acero", 1 / steelKg(12.7, 9, 1)],
  "acero-5-8": ["acero", 1 / steelKg(15.875, 9, 1)],
  "ceramico-piso-45": ["ceramico"],
  "porcelanato-60": ["porcelanato"],
  "pintura-latex": ["pintura", DEFAULT_MATERIAL_INPUT.coats / DEFAULT_MATERIAL_INPUT.coverage],
};

const emptyCrew: BudgetCrew = { operario: 0, oficial: 0, peon: 0 };

export function defaultBudgetItem(
  partida: { name: string; chapter?: string; grouped: boolean },
  materialCode?: Takeoff["materialCode"],
  materialUnit?: string,
): BudgetItem {
  const taggedChapter = partida.chapter ?? chapterFor(partida.name);
  const standalone = materialCode ? standaloneMaterials[materialCode] : undefined;
  const mode = partida.grouped
    ? recipeTypes.find(([pattern]) => pattern.test(partida.name))?.[1]
    : standalone?.[0];
  const factor = partida.grouped ? 1 : (standalone?.[1] ?? 1);
  const preset = mode ? tradeDefaults[mode] : undefined;
  const unit = partida.grouped ? (preset?.unit ?? "m²") : (materialUnit ?? "und.");
  const chapter =
    taggedChapter === "Sin capítulo" ? (preset?.chapter ?? taggedChapter) : taggedChapter;
  const yieldPerDay = (preset?.yieldPerDay ?? 0) * (unit === preset?.unit ? 1 : factor);
  return {
    unit,
    chapter,
    crew: { ...(preset?.crew ?? emptyCrew) },
    equipmentPen: 0,
    yieldPerDay: Math.round(yieldPerDay * 100) / 100,
  };
}
