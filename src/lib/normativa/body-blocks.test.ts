import { describe, expect, it } from "vitest";
import { RNE_CARDS } from "@/data/seed-rne";
import { isSummaryRedundant, parseBodyBlocks } from "./body-blocks";

describe("normative body blocks", () => {
  it("extracts the A.090 occupancy table and keeps its distinct summary", () => {
    const card = RNE_CARDS.find(({ slug }) => slug === "a090-aforo")!;
    const blocks = parseBodyBlocks(card.body);
    expect(blocks.map(({ kind }) => kind)).toEqual(["paragraph", "table", "paragraph"]);
    expect(blocks[1]).toMatchObject({
      headers: ["Uso", "m² por persona"],
      rows: expect.arrayContaining([
        { label: "Ambientes para oficinas administrativas", value: "10.0" },
      ]),
    });
    expect(isSummaryRedundant(card.summary, card.body.split("\n")[0])).toBe(false);
  });

  it("keeps the ramp text as a paragraph and retains its distinct summary", () => {
    const card = RNE_CARDS.find(({ slug }) => slug === "rampa-ancho-descanso")!;
    expect(parseBodyBlocks(card.body)).toEqual([{ kind: "paragraph", text: card.body }]);
    expect(isSummaryRedundant(card.summary, card.body)).toBe(false);
  });

  it("separates tables at blank lines and preserves unmatched lines", () => {
    expect(parseBodyBlocks("· Sala: 4,5 m2 por persona\n\n· Ancho: 1 m\n· Sin valor")).toEqual([
      {
        kind: "table",
        headers: ["Uso", "m² por persona"],
        rows: [{ label: "Sala", value: "4,5" }],
      },
      { kind: "table", headers: ["Concepto", "Valor"], rows: [{ label: "Ancho", value: "1 m" }] },
      { kind: "paragraph", text: "· Sin valor" },
    ]);
  });

  it("uses accent-insensitive overlap and ignores stopwords", () => {
    expect(isSummaryRedundant("Área útil de reunión", "El area util de paso")).toBe(true);
    expect(isSummaryRedundant("de la", "de la")).toBe(false);
    expect(isSummaryRedundant("Área útil de reunión", "Pasaje de reunión")).toBe(false);
  });
});
