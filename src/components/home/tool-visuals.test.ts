import { describe, expect, it } from "vitest";
import { disciplineVisual, homeShortcuts } from "./tool-visuals";

describe("Acceso rápido", () => {
  it("shows four fixed destinations with distinct icons", () => {
    const shortcuts = homeShortcuts("profesional");
    expect(shortcuts.map(({ href }) => href)).toEqual([
      "/calculadoras",
      "/metrados",
      "/normativa",
      "/normativa?tab=medidas",
    ]);
    expect(new Set(shortcuts.map(({ icon }) => icon)).size).toBe(4);
    expect(disciplineVisual("Seguridad").family).toBe("terracota");
  });

  it("prioriza Normativa y la matriz para Estudiante", () => {
    const shortcuts = homeShortcuts("estudiante");
    expect(shortcuts.map(({ href }) => href)).toEqual([
      "/normativa",
      "/calculadoras",
      "/matriz",
      "/normativa?tab=medidas",
    ]);
    expect(new Set(shortcuts.map(({ icon }) => icon)).size).toBe(4);
  });
});
