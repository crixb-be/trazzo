import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPEDIENTE_CHECKLIST_KEY } from "./workspace-storage";
import { migrateLegacyChecklist, saveProjectChecklist } from "./checklists";
import { db, type Project } from "./db";

vi.mock("./db", async (load) => {
  const actual = await load<typeof import("./db")>();
  return { ...actual, db: new actual.TrazzoDB("ChecklistTests") };
});
vi.mock("./sync", () => ({ scheduleSync: vi.fn() }));

const database = db!;
const key = EXPEDIENTE_CHECKLIST_KEY;
const values = new Map<string, string>();
const storage = {
  getItem: (name: string) => values.get(name) ?? null,
  removeItem: (name: string) => {
    values.delete(name);
  },
};

function project(id: string, updatedAt: string): Project {
  return {
    id,
    updatedAt,
    name: id,
    location: "",
    typology: "",
    client: "",
    builtArea: null,
    status: "activo",
    syncState: "local",
  };
}

const active = project("activa", "2026-11-01T00:00:00.000Z");
const recent = project("reciente", "2026-11-02T00:00:00.000Z");

beforeEach(async () => {
  values.clear();
  await database.open();
});
afterEach(async () => {
  await database.delete();
});

describe("migración del checklist general", () => {
  it("conserva notas y marcas existentes del proyecto activo y migra una sola vez", async () => {
    await database.projects.bulkPut([active, recent]);
    await saveProjectChecklist(active.id, { itemId: "aforo", checked: true });
    await saveProjectChecklist(active.id, {
      itemId: "ubicacion",
      note: "Pendiente del plano municipal",
    });
    const previous = await database.checklists.get({ projectId: active.id });
    const raw = '["ubicacion","aforo","obsoleto"]';
    values.set(key, raw);
    await Promise.all([
      migrateLegacyChecklist(database, storage, key, active.id),
      migrateLegacyChecklist(database, storage, key, recent.id),
    ]);
    expect(await database.checklists.get({ projectId: active.id })).toMatchObject({
      checked: {
        aforo: previous?.checked.aforo,
        ubicacion: { at: expect.any(String) },
      },
      notes: { ubicacion: "Pendiente del plano municipal" },
      syncState: "pending",
    });
    expect(await database.checklists.get({ projectId: recent.id })).toBeUndefined();
    expect(storage.getItem(key)).toBeNull();
    expect(await database.outbox.where("table").equals("checklists").count()).toBe(3);

    // Simulate retrying after a committed migration with the old localStorage key still present.
    await saveProjectChecklist(active.id, { reset: true });
    values.set(key, raw);
    await migrateLegacyChecklist(database, storage, key, active.id);
    const reset = await database.checklists.get({ projectId: active.id });
    expect(reset?.checked).toEqual({});
    expect(reset?.notes).toBeUndefined();
    expect(storage.getItem(key)).toBeNull();
  });

  it("espera a que haya proyectos y usa el más reciente si el activo no existe", async () => {
    values.set(key, '["salidas"]');
    await migrateLegacyChecklist(database, storage, key, "eliminado");
    expect(storage.getItem(key)).toBe('["salidas"]');

    await database.projects.bulkPut([active, recent]);
    await migrateLegacyChecklist(database, storage, key, "eliminado");
    expect(await database.checklists.get({ projectId: recent.id })).toMatchObject({
      checked: { salidas: { at: expect.any(String) } },
    });
    expect(storage.getItem(key)).toBeNull();
  });
});
