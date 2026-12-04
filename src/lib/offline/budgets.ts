import {
  DEFAULT_BUDGET_SETTINGS,
  defaultBudgetItem,
  recipeBudgetUnit,
  type BudgetSettings,
} from "@/data/apu-defaults";
import { MATERIALS } from "@/data/seed-rne";
import { roomPartTakeoffs, type RoomPart } from "@/lib/calculators/room";
import {
  budgetItemSchema,
  budgetPartida,
  budgetSettingsSchema,
  migrateBudgetItems,
  recipeBudgetKey,
} from "@/lib/projects/budget-schema";
import { db, nextUpdatedAt, type BudgetItem, type ProjectBudget, type Takeoff } from "./db";
import { enqueue, saveTakeoff } from "./repositories";
import { scheduleSync } from "./sync";

type BudgetChange = { settings: BudgetSettings } | { partidaKey: string; item: BudgetItem };

async function updateBudget<T>(
  projectId: string,
  update: (budget: ProjectBudget, takeoffs: Takeoff[]) => T | Promise<T>,
) {
  const local = db;
  if (!local) throw new Error("IndexedDB solo está disponible en el navegador.");
  const result = await local.transaction(
    "rw",
    [local.projects, local.takeoffs, local.budgets, local.outbox],
    async () => {
      if (!(await local.projects.get(projectId)))
        throw new Error("El proyecto ya no está disponible.");
      const previous = await local.budgets.get({ projectId });
      const takeoffs = await local.takeoffs.where("projectId").equals(projectId).toArray();
      const updatedAt = nextUpdatedAt(previous?.updatedAt);
      const row: ProjectBudget = {
        ...DEFAULT_BUDGET_SETTINGS,
        ...previous,
        id: previous?.id ?? projectId,
        projectId,
        items: migrateBudgetItems(previous?.items ?? {}, takeoffs),
        updatedAt,
        syncState: "pending",
      };
      const value = await update(row, takeoffs);
      await local.budgets.put(row);
      await enqueue("budgets", "upsert", row, updatedAt);
      return value;
    },
  );
  scheduleSync();
  return result;
}

export function saveProjectBudget(projectId: string, change: BudgetChange): Promise<ProjectBudget> {
  return updateBudget(projectId, (budget, takeoffs) => {
    if ("settings" in change) Object.assign(budget, budgetSettingsSchema.parse(change.settings));
    else {
      const { partidaKey, item } = change;
      if (!takeoffs.some((takeoff) => budgetPartida(takeoff).key === partidaKey))
        throw new Error("La partida ya no está disponible.");
      budget.items = {
        ...budget.items,
        [partidaKey]: budgetItemSchema.parse({ ...budget.items[partidaKey], ...item }),
      };
    }
    return budget;
  });
}

export function saveRecipeTakeoffs(projectId: string, parts: readonly RoomPart[]): Promise<number> {
  const recipes = parts.map((part) => ({ part, rows: roomPartTakeoffs(part, MATERIALS) }));
  return updateBudget(projectId, async (budget, takeoffs) => {
    const existing = new Set(takeoffs.map((takeoff) => budgetPartida(takeoff).key));
    let count = 0;
    for (const { part, rows } of recipes) {
      const key = recipeBudgetKey(part.chapter, part.name);
      const previous = budget.items[key];
      const unit = recipeBudgetUnit(part.id);
      // Only accumulate quantities whose full metrado is known and uses the recipe unit.
      const metrado = !existing.has(key)
        ? part.metrado
        : previous?.metrado && previous.unit === unit
          ? previous.metrado + part.metrado
          : undefined;
      budget.items[key] = budgetItemSchema.parse({
        ...defaultBudgetItem({ name: part.name, chapter: part.chapter, grouped: true }),
        ...previous,
        metrado,
        unit: previous?.unit ?? unit,
      });
      for (const row of rows) await saveTakeoff({ ...row, projectId });
      existing.add(key);
      count += rows.length;
    }
    return count;
  });
}
