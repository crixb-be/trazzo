import { describe, expect, it } from "vitest";
import { RNE_CARDS } from "@/data/seed-rne";
import { calculatorForCard, cardForCalculator } from "./calculator-links";

describe("normative card calculator links", () => {
  it.each([
    ["escaleras", "escalera-paso-contrapaso", "A.010"],
    ["rampas", "rampa-pendiente-maxima", "A.120"],
    ["pozos", "pozo-luz-ambientes-habitables", "A.020"],
    ["sismico", "consulta-e030", "E.030"],
    ["parking", "estacionamiento-accesible", "A.120"],
    ["evacuacion", "ancho-evacuacion-por-ocupante", "A.130"],
    ["agua", "dotacion-agua-vivienda", "IS.010"],
    ["comunales-a090", "a090-aforo", "A.090"],
    ["educacion", "a040-ocupantes", "A.040"],
    ["salud-nts113", "nts113-consultorios-areas", "NTS 113"],
  ] as const)("links %s in both directions", (tab, slug, normCode) => {
    expect(cardForCalculator(tab)).toEqual({ slug, normCode });
    expect(calculatorForCard(slug)).toBe(tab);
  });

  it.each([
    ["escalera-tramo-maximo", "escaleras"],
    ["rampa-ancho-descanso", "rampas"],
    ["pozo-luz-servicios", "pozos"],
    ["distancia-maxima-recorrido", "evacuacion"],
    ["escalera-evacuacion-ancho", "evacuacion"],
    ["dotacion-agua-multifamiliar", "agua"],
    ["a090-estacionamientos", "comunales-a090"],
    ["a040-alcance", "educacion"],
    ["minedu208-aula", "educacion"],
    ["nts113-altura-libre", "salud-nts113"],
  ])("links secondary card %s", (slug, tab) => {
    expect(RNE_CARDS.some((card) => card.slug === slug)).toBe(true);
    expect(calculatorForCard(slug)).toBe(tab);
  });

  it("has no link for unmatched cards or tools", () => {
    expect(calculatorForCard("giro-silla-ruedas")).toBeNull();
    expect(cardForCalculator("materiales")).toBeNull();
  });
});
