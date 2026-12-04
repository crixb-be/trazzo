import { z } from "zod";
import type { ProjectBudget, Takeoff } from "@/lib/offline/db";

export const MAX_SCHEDULE_WEEK = 5200;
const nonNegative = z.number().finite().nonnegative();
const week = z.number().int().min(1).max(MAX_SCHEDULE_WEEK);
const crew = z.object({ operario: nonNegative, oficial: nonNegative, peon: nonNegative });

export const budgetItemSchema = z.object({
  metrado: nonNegative.optional(),
  unit: z.string().trim().min(1).optional(),
  yieldPerDay: nonNegative,
  crew,
  equipmentPen: nonNegative,
  chapter: z.string().optional(),
  startWeek: week.optional(),
  durationWeeks: week.optional(),
});

export const budgetSettingsSchema = z.object({
  overheadPct: nonNegative,
  profitPct: nonNegative,
  igv: z.boolean(),
  toolsPct: nonNegative,
  wages: crew,
});

export const projectBudgetSchema = budgetSettingsSchema.extend({
  id: z.string().min(1),
  projectId: z.string().min(1),
  items: z.record(budgetItemSchema),
  updatedAt: z.string().datetime({ offset: true }),
  syncState: z.enum(["local", "pending", "synced"]),
}) satisfies z.ZodType<ProjectBudget>;

export function recipeBudgetKey(chapter: string, name: string) {
  return `[${chapter}] ${name}`;
}

export function budgetPartida({ id, partName }: Pick<Takeoff, "id" | "partName">) {
  const recipe = partName.match(/^\[(.+?)\] (.+?) · (.+)$/);
  if (!recipe) return { key: id, name: partName, grouped: false } as const;
  const [, chapter, name, materialName] = recipe;
  return {
    key: recipeBudgetKey(chapter, name),
    name,
    chapter,
    materialName,
    grouped: true,
  } as const;
}

/** Legacy row IDs still identify standalone partidas. Grouped material row IDs no longer apply. */
export function migrateBudgetItems(
  items: ProjectBudget["items"],
  takeoffs: readonly Pick<Takeoff, "id" | "partName">[],
): ProjectBudget["items"] {
  const keys = new Set(takeoffs.map((row) => budgetPartida(row).key));
  return Object.fromEntries(Object.entries(items).filter(([key]) => keys.has(key)));
}
