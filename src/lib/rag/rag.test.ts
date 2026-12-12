import { describe, expect, it } from "vitest";
import { RNE_CARDS } from "@/data/seed-rne";
import { citationForCard, parseCitations } from "./citations";
import { buildLocalAnswer, buildSystemPrompt } from "./prompt";
import { retrieveLocal } from "./retrieve";

const CITATION = /\[(?:NTS 113|[A-Z]{1,3}\.\d{3})\s+[^\]]+\]/g;

describe("local RAG", () => {
  it("keeps the extractive answer to the clearly relevant cards", () => {
    const chunks = retrieveLocal("ancho de puerta de baño", "extractive");
    expect(chunks.length).toBeLessThanOrEqual(3);
    expect(chunks[0]?.slug).toBe("puerta-accesible-ancho");
    expect(
      chunks.some((chunk) => chunk.slug.includes("rampa") || chunk.slug.includes("agua")),
    ).toBe(false);
  });

  it("gives the model width, height and accessibility for an everyday door question", () => {
    const slugs = retrieveLocal("¿cuánto debe medir la puerta del baño?", "synthesis").map(
      (chunk) => chunk.slug,
    );
    expect(slugs.length).toBeGreaterThanOrEqual(3);
    expect(slugs.length).toBeLessThanOrEqual(6);
    expect(slugs).toContain("puerta-accesible-ancho");
    expect(slugs).toContain("vano-puerta-altura");
  });

  it("builds a cited local answer with the reference value", () => {
    const chunks = retrieveLocal("ancho de puerta de baño").slice(0, 1);
    const answer = buildLocalAnswer("ancho de puerta de baño", chunks);
    expect(answer.match(CITATION)?.length).toBe(1);
    expect(answer.length).toBeLessThan(600);
    expect(answer).toContain(String(chunks[0]?.card?.min_value));
  });

  it("lists every related card with its own citation in the local answer", () => {
    const chunks = retrieveLocal("medida de puerta", "extractive");
    const answer = buildLocalAnswer("medida de puerta", chunks);
    expect(chunks.length).toBeGreaterThan(1);
    expect(answer.match(CITATION)?.length).toBe(chunks.length);
    expect(answer).toContain("**También aplica:**");
  });

  it("shows an already formatted slope in related answers without repeating its decimal value", () => {
    const primary = retrieveLocal("medida de puerta", "extractive")[0];
    const ramp = RNE_CARDS.find(({ slug }) => slug === "rampa-pendiente-maxima")!;
    const answer = buildLocalAnswer("rampa", [
      primary,
      { ...primary, slug: ramp.slug, card: ramp, citation: citationForCard(ramp) },
    ]);
    expect(answer).toContain("(10 % hasta 0.30 m)");
    expect(answer).not.toContain("10 10 %");
  });

  it("puts the technical terms and exact citations in the system prompt", () => {
    const chunks = retrieveLocal("medida de puerta", "synthesis");
    const prompt = buildSystemPrompt(chunks, ["ancho mínimo", "altura libre"]);
    expect(prompt).toContain("ancho mínimo, altura libre");
    for (const chunk of chunks) expect(prompt).toContain(`Cita exacta: ${chunk.citation}`);
  });
});

describe("card-specific citations", () => {
  it("links each shared A.130 Arts. 22–24 citation to its own card", () => {
    const shared = RNE_CARDS.filter(
      ({ norm_code, article }) => norm_code === "A.130" && article === "Arts. 22–24",
    );
    expect(shared.length).toBeGreaterThan(1);
    for (const card of shared) {
      const [segment] = parseCitations(citationForCard(card));
      expect(segment.href).toBe(`/normativa/${card.slug}`);
    }
  });

  it.each([
    ["[MINEDU 208 Cuadro N° 12 y num. 11.1.1 · Aula de primaria y secundaria]", "minedu208-aula"],
    ["[NTS 113 Num. 6.2.1.6 · Altura libre en establecimientos I-1 a I-4]", "nts113-altura-libre"],
    ["[A.090 Art. 11 · Aforo por uso en servicios comunales]", "a090-aforo"],
  ])("resolves the citation %s", (citation, slug) => {
    const [segment] = parseCitations(citation);
    expect(segment).toMatchObject({ slug, href: `/normativa/${slug}` });
  });

  it("still resolves the legacy article-only format", () => {
    const [segment] = parseCitations("[A.010 Cap. VI - Vanos]");
    expect(segment.href).toBe("/normativa/vano-puerta-altura");
  });
});
