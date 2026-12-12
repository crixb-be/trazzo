import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { RNE_CARDS } from "../seed-rne";
import articles from "./a130-articles.json";
import documents from "./documents.json";

it("cada ficha contrastada identifica su PDF, página y resolución", () => {
  const documented = RNE_CARDS.filter((card) => card.source_document);
  expect(documented).toHaveLength(28);
  expect(new Set(RNE_CARDS.map((card) => card.slug)).size).toBe(RNE_CARDS.length);
  for (const card of documented) {
    expect(card.verified_at, card.slug).toBeTruthy();
    expect(card.source_resolution, card.slug).toBeTruthy();
    expect(card.article, card.slug).not.toMatch(/pendiente/i);
    const doc = documents.find((doc) => doc.file === card.source_document);
    expect(doc, card.slug).toBeDefined();
    expect(card.source_sha256, card.slug).toBe(doc?.sha256);
    expect(card.source_page, card.slug).toBeGreaterThanOrEqual(1);
    expect(card.source_page, card.slug).toBeLessThanOrEqual(Number(doc?.pages));
  }
});

it("el manifiesto contiene 18 PDFs normativos y dos libros", () => {
  expect(documents.filter((doc) => doc.category === "RNE obligatorio")).toHaveLength(18);
  expect(documents.filter((doc) => doc.category !== "RNE obligatorio")).toHaveLength(2);
  for (const doc of documents) {
    if (!existsSync(doc.file)) continue;
    expect(createHash("sha256").update(readFileSync(doc.file)).digest("hex"), doc.file).toBe(
      doc.sha256,
    );
  }
});

it("A.130 conserva los 218 artículos en orden y sin saltos", () => {
  expect(articles.map(({ article }) => article)).toEqual(
    Array.from({ length: 218 }, (_, i) => i + 1),
  );
  expect(articles.find(({ article }) => article === 22)?.text).toContain("0.005");
  expect(articles.find(({ article }) => article === 26)?.text).toContain("45.0");
});

it("conserva el ancho contrastado de la puerta y el estacionamiento accesibles", () => {
  expect(RNE_CARDS.find(({ slug }) => slug === "puerta-accesible-ancho")?.min_value).toBe(1);
  expect(RNE_CARDS.find(({ slug }) => slug === "estacionamiento-accesible")?.min_value).toBe(3.7);
});
