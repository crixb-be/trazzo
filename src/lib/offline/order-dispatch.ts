import type { Material } from "@/data/seed-rne";
import { orderDispatchTakeoffIds, orderFingerprint } from "@/lib/calculators/dosage/dispatch";
import { orderItemTakeoffs } from "@/lib/calculators/dosage/metrado";
import type { OrderItem } from "@/lib/calculators/dosage/order";
import { db, nextUpdatedAt, type Takeoff } from "./db";
import { enqueue } from "./repositories";
import { scheduleSync } from "./sync";

type OrderDispatchResult =
  | { status: "sent"; projectName: string; count: number }
  | { status: "duplicate"; projectName: string }
  | { status: "empty" };

export async function sendOrderToProject(
  projectId: string,
  items: readonly OrderItem[],
  catalog: readonly Material[],
): Promise<OrderDispatchResult> {
  const localDb = db;
  if (!localDb) throw new Error("IndexedDB solo está disponible en el navegador.");
  const rows = orderItemTakeoffs(items, catalog);
  if (rows.length === 0) return { status: "empty" };

  const ids = orderDispatchTakeoffIds(projectId, orderFingerprint(items), rows.length);
  const result = await localDb.transaction<OrderDispatchResult>(
    "rw",
    [localDb.projects, localDb.takeoffs, localDb.outbox],
    async () => {
      const project = await localDb.projects.get(projectId);
      if (!project) throw new Error("El proyecto no existe.");
      const existing = await localDb.takeoffs.bulkGet(ids);
      if (existing.some((row) => row?.projectId === projectId)) {
        return { status: "duplicate", projectName: project.name };
      }

      for (const [index, input] of rows.entries()) {
        const row: Takeoff = {
          ...input,
          id: ids[index],
          projectId,
          updatedAt: nextUpdatedAt(existing[index]?.updatedAt),
          syncState: "pending",
        };
        await localDb.takeoffs.put(row);
        await enqueue("takeoffs", "upsert", row, row.updatedAt);
      }
      return { status: "sent", projectName: project.name, count: rows.length };
    },
  );
  if (result.status === "sent") scheduleSync();
  return result;
}

export async function isOrderSentToProject(
  projectId: string,
  items: readonly OrderItem[],
  catalog: readonly Material[],
): Promise<boolean> {
  const localDb = db;
  if (!localDb) throw new Error("IndexedDB solo está disponible en el navegador.");
  const rows = orderItemTakeoffs(items, catalog);
  if (rows.length === 0) return false;

  const ids = orderDispatchTakeoffIds(projectId, orderFingerprint(items), rows.length);
  const existing = await localDb.takeoffs.bulkGet(ids);
  return existing.some((row) => row?.projectId === projectId);
}
