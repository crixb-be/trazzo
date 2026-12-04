import Dexie from "dexie";
import { parseChecklist, type ChecklistItemId } from "@/lib/studio/checklist";
import { db, nextUpdatedAt, type ProjectChecklist, type TrazzoDB } from "./db";
import { scheduleSync } from "./sync";

const MIGRATION_RECEIPT = "checklists:legacy-migrated";

async function projectChecklistId(projectId: string): Promise<string> {
  // Devices editing offline must produce the same ID, distinct from the budget's project ID.
  const input = new TextEncoder().encode("trazzo:project-checklist:" + projectId);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

async function newVersion(
  projectId: string,
  previous?: ProjectChecklist,
): Promise<ProjectChecklist> {
  return {
    ...previous,
    id: previous?.id ?? (await Dexie.waitFor(projectChecklistId(projectId))),
    projectId,
    checked: { ...previous?.checked },
    updatedAt: nextUpdatedAt(previous?.updatedAt),
    syncState: "pending",
  };
}

async function queueChecklist(local: TrazzoDB, row: ProjectChecklist) {
  await local.checklists.put(row);
  await local.outbox.add({
    table: "checklists",
    op: "upsert",
    payload: row,
    createdAt: row.updatedAt,
  });
}

type ChecklistChange =
  | { itemId: ChecklistItemId; checked: boolean }
  | { itemId: ChecklistItemId; note: string }
  | { checkedItems: readonly ChecklistItemId[] }
  | { reset: true };

export async function saveProjectChecklist(projectId: string, change: ChecklistChange) {
  const local = db;
  if (!local) throw new Error("El almacenamiento local no está disponible.");
  await local.transaction("rw", [local.projects, local.checklists, local.outbox], async () => {
    if (!(await local.projects.get(projectId)))
      throw new Error("El proyecto ya no está disponible.");
    const previous = await local.checklists.get({ projectId });
    const row = await newVersion(projectId, previous);
    if ("reset" in change) {
      row.checked = {};
      delete row.notes;
    } else if ("checkedItems" in change) {
      for (const id of change.checkedItems) row.checked[id] ??= { at: row.updatedAt };
    } else if ("checked" in change) {
      if (change.checked) row.checked[change.itemId] ??= { at: row.updatedAt };
      else delete row.checked[change.itemId];
    } else {
      const notes = { ...row.notes };
      const note = change.note.trim();
      if (note) notes[change.itemId] = note;
      else delete notes[change.itemId];
      row.notes = notes;
    }
    await queueChecklist(local, row);
  });
  scheduleSync();
}

export async function migrateLegacyChecklist(
  local: TrazzoDB,
  storage: Pick<Storage, "getItem" | "removeItem">,
  key: string,
  activeProjectId: string | null,
): Promise<void> {
  const raw = storage.getItem(key);
  if (raw === null) return;
  const checked = parseChecklist(raw);
  const migrated =
    !checked.size ||
    (await local.transaction(
      "rw",
      [local.projects, local.checklists, local.outbox, local.meta],
      async () => {
        if ((await local.meta.get(MIGRATION_RECEIPT))?.value === raw) return true;
        const active = activeProjectId ? await local.projects.get(activeProjectId) : undefined;
        const project = active ?? (await local.projects.orderBy("updatedAt").last());
        if (!project) return false;
        const previous = await local.checklists.get({ projectId: project.id });
        const additions = [...checked].filter((id) => !previous?.checked[id]);
        if (additions.length) {
          const row = await newVersion(project.id, previous);
          for (const id of additions) row.checked[id] = { at: row.updatedAt };
          await queueChecklist(local, row);
        }
        // If the tab closes before localStorage is cleared, a retry must not reapply the marks.
        await local.meta.put({ key: MIGRATION_RECEIPT, value: raw });
        return true;
      },
    ));
  if (migrated) {
    if (checked.size) scheduleSync();
    if (storage.getItem(key) === raw) storage.removeItem(key);
  }
}
