import { expect, it } from "vitest";
import { RNE_CARDS } from "@/data/seed-rne";
import { catalogRow, documentedCatalog } from "./documented-catalog";

const documented = RNE_CARDS.find(({ slug }) => slug === "puerta-accesible-ancho")!;
const generic = RNE_CARDS.find(({ slug }) => slug === "estructuras-cargas-e020")!;

it("protege la ficha contrastada cuando llega una fila antigua del mismo slug", () => {
  const stale = { ...catalogRow(documented), verified_at: null, min_value: 0.9 };
  expect(documentedCatalog([stale])[0]).toBe(documented);
});

it("conserva las filas remotas sin una ficha contrastada local, incluso slugs nuevos", () => {
  const remote = { ...generic, title: "Cargas de diseño (revisión remota)" };
  const unknown = { ...remote, slug: "ficha-remota-nueva" };
  const result = documentedCatalog([remote, unknown]);
  expect(result).toHaveLength(2);
  expect(result[0]).toBe(remote);
  expect(result[1]).toBe(unknown);
});

it("proyecta las columnas de Supabase y conserva la trazabilidad", () => {
  const row = catalogRow(documented);
  expect(row).not.toHaveProperty("source_document");
  expect(row).not.toHaveProperty("source_page");
  expect(row).not.toHaveProperty("source_sha256");
  expect(row.source_resolution).toBe(documented.source_resolution);
  expect(row.legal_note).toContain(
    `Fuente: ${documented.source_document}; página PDF ${documented.source_page}; SHA-256 ${documented.source_sha256}.`,
  );
  expect(catalogRow(generic).legal_note).toBe(generic.legal_note);
});
