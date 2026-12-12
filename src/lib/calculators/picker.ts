import { FIELD_EXTRA_TOOLS } from "./field-extra";
import type { CalculatorTab } from "./types";

export const CALCULATOR_TABS: Array<{ id: CalculatorTab; label: string }> = [
  { id: "aforo", label: "Aforo" },
  { id: "sanitarios", label: "Aparatos sanitarios" },
  { id: "luz", label: "Luz y ventilación" },
  { id: "parking", label: "Plazas accesibles" },
  { id: "cabida", label: "Cabida de terreno" },
  { id: "utilidades", label: "Utilidades de campo" },
  { id: "materiales", label: "Acabados y presupuesto" },
  { id: "dosificacion", label: "Dosificación y materiales en obra" },
  { id: "escaleras", label: "Escaleras" },
  { id: "rampas", label: "Rampas" },
  { id: "agua", label: "Dotación de agua" },
  { id: "instalaciones", label: "Instalaciones · IS.010 / EM.010" },
  { id: "sismico", label: "Sismorresistente · E.030" },
  { id: "pozos", label: "Pozos de luz" },
  { id: "evacuacion", label: "Evacuación" },
  { id: "salud-nts113", label: "Salud · NTS 113" },
  { id: "comunales-a090", label: "Servicios Comunales · A.090" },
  { id: "educacion", label: "Educación · A.040 / MINEDU" },
  ...FIELD_EXTRA_TOOLS,
];

export function normalizeTab(value: string | null): CalculatorTab {
  return CALCULATOR_TABS.some((tab) => tab.id === value) ? (value as CalculatorTab) : "escaleras";
}

export const CALCULATOR_GROUPS: readonly { label: string; ids: readonly CalculatorTab[] }[] = [
  { label: "Circulación", ids: ["escaleras", "rampas", "evacuacion", "aforo", "parking"] },
  { label: "Dotaciones", ids: ["agua", "sanitarios", "luz", "pozos"] },
  { label: "Instalaciones", ids: ["instalaciones"] },
  { label: "Estructuras", ids: ["sismico"] },
  { label: "Salud, Educación y Comunales", ids: ["salud-nts113", "educacion", "comunales-a090"] },
  {
    label: "Obra",
    ids: ["dosificacion", "materiales", "utilidades", "cabida", "techo", "ocupacion"],
  },
  { label: "Conversores", ids: ["escalas", "pies"] },
];

export const RECENT_CALCULATORS_KEY = "trazzo-recent-calculators";

export function parseRecentCalculators(raw: string | null): CalculatorTab[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return [];
    return [
      ...new Set(
        data.filter((id): id is CalculatorTab => CALCULATOR_TABS.some((tab) => tab.id === id)),
      ),
    ].slice(0, 4);
  } catch {
    return [];
  }
}

export function recordRecentCalculator(
  recent: readonly CalculatorTab[],
  current: CalculatorTab,
): CalculatorTab[] {
  return [current, ...recent.filter((id) => id !== current)].slice(0, 4);
}
