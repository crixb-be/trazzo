import { describe, expect, it } from "vitest";
import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import { budgetItemSchema, migrateBudgetItems, projectBudgetSchema } from "./budget-schema";

const wallKey = "[Albañilería] Muro de ladrillo";
const legacy = {
  yieldPerDay: 390,
  crew: { operario: 1, oficial: 0, peon: 0.5 },
  equipmentPen: 0.5,
  chapter: "Muros",
  startWeek: 2,
};
const wall = { ...legacy, metrado: 10, unit: "m²", yieldPerDay: 10 };

describe("presupuesto guardado", () => {
  it("lee presupuestos anteriores y conserva los ajustes de partidas independientes", () => {
    const record = projectBudgetSchema.parse({
      ...DEFAULT_BUDGET_SETTINGS,
      id: "p1",
      projectId: "p1",
      items: { standalone: legacy, brick: legacy, missing: legacy, [wallKey]: wall },
      updatedAt: "2026-12-04T10:00:00.000Z",
      syncState: "synced",
    });
    expect(
      migrateBudgetItems(record.items, [
        { id: "standalone", partName: "[Albañilería] Trabajo suelto" },
        { id: "brick", partName: wallKey + " · Ladrillo" },
        { id: "cement", partName: wallKey + " · Cemento" },
      ]),
    ).toEqual({ standalone: legacy, [wallKey]: wall });
  });

  it.each([{ metrado: -1 }, { metrado: Infinity }, { metrado: "10" }, { unit: " " }])(
    "rechaza medidas inválidas: %o",
    (change) => expect(budgetItemSchema.safeParse({ ...wall, ...change }).success).toBe(false),
  );
});
