import { RNE_CARDS } from "@/data/seed-rne";
import type { CalculatorTab } from "@/lib/calculators/types";

const primaryCards: Partial<Record<CalculatorTab, string>> = {
  escaleras: "escalera-paso-contrapaso",
  rampas: "rampa-pendiente-maxima",
  pozos: "pozo-luz-ambientes-habitables",
  parking: "estacionamiento-accesible",
  evacuacion: "ancho-evacuacion-por-ocupante",
  agua: "dotacion-agua-vivienda",
  sismico: "consulta-e030",
  "comunales-a090": "a090-aforo",
  educacion: "a040-ocupantes",
  "salud-nts113": "nts113-consultorios-areas",
};

const additionalSlugs = new Map<string, CalculatorTab>([
  ["escalera-tramo-maximo", "escaleras"],
  ["rampa-ancho-descanso", "rampas"],
  ["pozo-luz-servicios", "pozos"],
  ["distancia-maxima-recorrido", "evacuacion"],
  ["escalera-evacuacion-ancho", "evacuacion"],
  ["dotacion-agua-multifamiliar", "agua"],
]);

const primarySlugs = new Map(
  (Object.entries(primaryCards) as [CalculatorTab, string][]).map(([tab, slug]) => [slug, tab]),
);

export function calculatorForCard(slug: string): CalculatorTab | null {
  if (slug.startsWith("a090-")) return "comunales-a090";
  if (slug.startsWith("a040-") || slug.startsWith("minedu208-")) return "educacion";
  if (slug.startsWith("nts113-")) return "salud-nts113";
  return primarySlugs.get(slug) ?? additionalSlugs.get(slug) ?? null;
}

export function cardForCalculator(tab: CalculatorTab): { slug: string; normCode: string } | null {
  const card = RNE_CARDS.find(({ slug }) => slug === primaryCards[tab]);
  return card ? { slug: card.slug, normCode: card.norm_code } : null;
}
