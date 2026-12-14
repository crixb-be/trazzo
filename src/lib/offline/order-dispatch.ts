import type { Material } from "@/data/seed-rne";
import { legacyOrderTakeoffIds, orderTakeoffId } from "@/lib/calculators/dosage/dispatch";
import {
  orderTakeoffs,
  orderTakeoffSubtotal,
  type DosageOrder,
} from "@/lib/calculators/dosage/metrado";
import { db, nextUpdatedAt, type Takeoff, type TrazzoDB } from "./db";
import { enqueue } from "./repositories";
import { DELETION_PREFIX } from "./sync-keys";
import { scheduleSync } from "./sync";

type OrderDispatchStatus = "empty" | "new" | "current" | "outdated";
type OrderDispatchResult =
  | { status: "sent" | "updated" | "unchanged"; projectName: string; count: number }
  | { status: "empty" };
type DispatchRow = ReturnType<typeof orderTakeoffs>[number] & { id: string };

function plannedRows(projectId: string, order: DosageOrder, catalog: readonly Material[]) {
  return orderTakeoffs(order, catalog).map((row) => ({
    ...row,
    id: orderTakeoffId(projectId, order.id, row.materialCode),
  }));
}

async function linkedRows(
  local: TrazzoDB,
  projectId: string,
  order: DosageOrder,
  catalog: readonly Material[],
) {
  const legacyIds = new Set(legacyOrderTakeoffIds(projectId, order.items, catalog));
  const rows = await local.takeoffs
    .where("projectId")
    .equals(projectId)
    .filter((row) => (order.id !== "" && row.sourceRef === order.id) || legacyIds.has(row.id))
    .toArray();
  return new Map(rows.map((row) => [row.id, row]));
}

function matches(row: DispatchRow, existing?: Takeoff): boolean {
  return (
    existing?.materialCode === row.materialCode &&
    existing.quantity === row.quantity &&
    existing.partName === row.partName
  );
}

export async function getOrderDispatchStatus(
  projectId: string,
  order: DosageOrder,
  catalog: readonly Material[],
): Promise<OrderDispatchStatus> {
  const local = db;
  if (!local) throw new Error("IndexedDB solo está disponible en el navegador.");
  const rows = plannedRows(projectId, order, catalog);
  if (rows.length === 0) return "empty";
  const existing = await linkedRows(local, projectId, order, catalog);
  if (existing.size === 0) return "new";
  return rows.length === existing.size && rows.every((row) => matches(row, existing.get(row.id)))
    ? "current"
    : "outdated";
}

export async function sendOrderToProject(
  projectId: string,
  order: DosageOrder,
  catalog: readonly Material[],
): Promise<OrderDispatchResult> {
  const local = db;
  if (!local) throw new Error("IndexedDB solo está disponible en el navegador.");
  if (!order.id.trim()) throw new Error("El pedido no tiene un identificador.");
  const rows = plannedRows(projectId, order, catalog);
  const result = await local.transaction<OrderDispatchResult>(
    "rw",
    [local.projects, local.takeoffs, local.outbox, local.meta],
    async () => {
      const project = await local.projects.get(projectId);
      if (!project) throw new Error("El proyecto no existe.");
      if (rows.length === 0) return { status: "empty" };

      const existing = await linkedRows(local, projectId, order, catalog);
      const ids = new Set(rows.map(({ id }) => id));
      const obsolete = [...existing.values()].filter(({ id }) => !ids.has(id));
      const changed = rows.filter((row) => !matches(row, existing.get(row.id)));
      const summary = { projectName: project.name, count: rows.length };
      if (obsolete.length === 0 && changed.length === 0) return { ...summary, status: "unchanged" };

      // Restored IDs must supersede both pending and synced deletions.
      const pendingDeletes = new Map<string, string>();
      if (changed.some(({ id }) => !existing.has(id))) {
        const deletions = await local.outbox
          .where("table")
          .equals("takeoffs")
          .filter(({ op }) => op === "delete")
          .toArray();
        for (const { payload, createdAt } of deletions) {
          const { id } = payload as { id: string };
          if (createdAt > (pendingDeletes.get(id) ?? "")) pendingDeletes.set(id, createdAt);
        }
      }

      for (const row of obsolete) {
        await local.takeoffs.delete(row.id);
        await enqueue("takeoffs", "delete", { id: row.id }, nextUpdatedAt(row.updatedAt));
      }
      for (const input of changed) {
        const previous = existing.get(input.id);
        const deletion = previous
          ? undefined
          : await local.meta.get(DELETION_PREFIX + "takeoffs:" + input.id);
        const pendingDeletion = pendingDeletes.get(input.id);
        const lastDeletion =
          (pendingDeletion ?? "") > (deletion?.value ?? "") ? pendingDeletion : deletion?.value;
        const unitPricePen = previous?.unitPricePen ?? input.unitPricePen;
        const row: Takeoff = {
          ...input,
          projectId,
          unitPricePen,
          subtotalPen: orderTakeoffSubtotal(input.total, unitPricePen),
          updatedAt: nextUpdatedAt(previous?.updatedAt ?? lastDeletion),
          syncState: "pending",
        };
        await local.takeoffs.put(row);
        await enqueue("takeoffs", "upsert", row, row.updatedAt);
      }
      return { ...summary, status: existing.size ? "updated" : "sent" };
    },
  );
  if (result.status === "sent" || result.status === "updated") scheduleSync();
  return result;
}
