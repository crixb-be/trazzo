import { describe, expect, it } from "vitest";
import { calculateConcrete } from "./concrete";
import { calculateMasonry } from "./masonry";
import { calculateMortar } from "./mortar";
import { createOrderItem } from "./order";
import { calculateSteel } from "./steel";
import { DEFAULT_DOSAGE_STATE } from "./storage";
import {
  concreteSummary,
  masonrySummary,
  mortarSummary,
  orderSummary,
  steelSummary,
  formatDosageNumber,
} from "./summary";
import { DOSAGE_REFERENCE_NOTE } from "./tables";

describe("resúmenes de dosificación", () => {
  it("formatea números con la configuración de Perú", () => {
    expect(formatDosageNumber(1234.567, 2)).toBe(
      (1234.567).toLocaleString("es-PE", { maximumFractionDigits: 2 }),
    );
  });

  it("exporta dosificación de concreto y deduplica advertencias", () => {
    const input = { ...DEFAULT_DOSAGE_STATE.concrete, wastePercent: 26 };
    const result = calculateConcrete(input);
    const text = concreteSummary(input, {
      ...result,
      warnings: [...result.warnings, ...result.warnings],
    });
    expect(text).toContain("*TRAZZO · Concreto f'c 210*\n• ");
    expect(text).toContain("Proporción: 1 : 2 : 2");
    expect(text).toContain("• Cemento Portland tipo I (bolsa 42.5 kg): 8 bolsas");
    expect(text.match(/desperdicio supera/g)).toHaveLength(1);
    expect(text.split(DOSAGE_REFERENCE_NOTE)).toHaveLength(2);
    expect(text.endsWith(DOSAGE_REFERENCE_NOTE)).toBe(true);
  });

  it("incluye el uso del mortero, el aparejo y el criterio de corte en sus resúmenes", () => {
    const { mortar, masonry, steel } = DEFAULT_DOSAGE_STATE;
    expect(mortarSummary(mortar, calculateMortar(mortar))).toContain(
      "*TRAZZO · Mortero para tarrajeo 1:5*",
    );
    expect(masonrySummary(masonry, calculateMasonry(masonry))).toContain(
      "King Kong 18 huecos · Soga",
    );
    expect(steelSummary(steel, calculateSteel(steel))).toContain(
      "Gobierna el despiece: 3 piezas por varilla",
    );
  });

  it("resume la advertencia de un cálculo inválido", () => {
    const input = { ...DEFAULT_DOSAGE_STATE.masonry, jointCm: 0 };
    const text = masonrySummary(input, calculateMasonry(input));
    expect(text).toContain("• La junta debe estar entre 1.0 y 1.5 cm");
    expect(text).not.toContain("*Materiales*");
    expect(text.endsWith(DOSAGE_REFERENCE_NOTE)).toBe(true);
  });
});

describe("resumen del pedido de obra", () => {
  const date = new Date(2026, 11, 10, 12);
  const items = [
    createOrderItem("concreto", "Zapatas", "3.60 m³ · f'c 210 kg/cm² (1 : 2 : 2) · desp. 5 %", [
      { key: "cemento", quantity: 20.433 },
      { key: "arena-gruesa", quantity: 1.118 },
      { key: "agua", quantity: 390.6 },
    ]),
    createOrderItem(
      "acero",
      "Vigas",
      "100 piezas de 5 m",
      [{ key: "acero-3-8", quantity: 100 }],
      504,
    ),
  ];

  it("exporta la referencia, los materiales consolidados y las partidas", () => {
    expect(orderSummary({ reference: " Casa en Lima ", items, date })).toBe(
      [
        "*TRAZZO · Pedido de obra*",
        "Obra: Casa en Lima",
        "Fecha: 10/12/2026",
        "",
        "*Materiales*",
        "• Cemento Portland tipo I (bolsa 42.5 kg): 21 bolsas",
        "• Arena gruesa: 1.12 m³",
        '• Acero corrugado 3/8": 100 varillas de 9 m (504 kg)',
        "_Totales redondeados sobre la suma exacta de partidas._",
        "",
        "*Partidas*",
        "1. Zapatas — 3.60 m³ · f'c 210 kg/cm² (1 : 2 : 2) · desp. 5 %",
        "2. Vigas — 100 piezas de 5 m",
        "",
        "Cantidades con desperdicio incluido. " + DOSAGE_REFERENCE_NOTE,
      ].join("\n"),
    );
  });

  it("omite la referencia vacía y devuelve texto vacío si no hay partidas", () => {
    expect(orderSummary({ reference: " ", items, date })).not.toContain("Obra:");
    expect(orderSummary({ reference: "Casa en Lima", items: [], date })).toBe("");
  });
});
