import "fake-indexeddb/auto";
import { db } from "./db";
import { deleteClient } from "./clients";
import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import { describe, expect, it, vi } from "vitest";
import {
  backupFileName,
  buildBackup,
  checkProjectLimit,
  describeBackup,
  exportBackup,
  importBackup,
  parseBackup,
  type BackupContents,
} from "./backup";

vi.mock("./db", async (load) => {
  const actual = await load<typeof import("./db")>();
  return { ...actual, db: new actual.TrazzoDB("ClientBackupTests") };
});
vi.mock("./sync", () => ({ scheduleSync: vi.fn() }));

const contents: BackupContents = {
  siteLogs: [],
  projects: [
    {
      id: "p1",
      name: "Casa Lima",
      location: "",
      typology: "",
      client: "Constructora Lima",
      clientId: "9165ee8f-3ab7-44bb-8b69-a01a1fde3297",
      builtArea: null,
      status: "activo",
      updatedAt: "2026-11-16T00:00:00.000Z",
      syncState: "synced",
    },
  ],
  takeoffs: [],
  budgets: [
    {
      ...DEFAULT_BUDGET_SETTINGS,
      id: "p1",
      projectId: "p1",
      items: {},
      updatedAt: "2026-11-16T00:00:00.000Z",
      syncState: "synced",
    },
  ],
  checklists: [
    {
      id: "c1",
      projectId: "p1",
      checked: { aforo: { at: "2026-11-16T12:00:00.000Z" } },
      notes: { aforo: "Verificado en planos." },
      updatedAt: "2026-11-16T12:00:00.000Z",
      syncState: "pending",
    },
  ],
  feeQuotes: [],
  clients: [
    {
      id: "9165ee8f-3ab7-44bb-8b69-a01a1fde3297",
      name: "Constructora Lima",
      document: "20123456789",
      email: "contacto@example.test",
      phone: "",
      address: "Av. Lima 123",
      notes: "Coordinar antes de la visita.",
      createdAt: "2026-11-16T00:00:00.000Z",
      updatedAt: "2026-11-16T00:00:00.000Z",
      syncState: "synced",
    },
  ],
  projectNotes: [
    {
      id: "n1",
      projectId: "p1",
      eyebrow: "RESULTADO / A.010",
      title: "15 contrapasos",
      subtitle: "",
      rows: [],
      notes: [],
      createdAt: "2026-11-16T00:00:00.000Z",
    },
  ],
  projectLinks: [],
  projectPhotos: [
    {
      id: "f1",
      projectId: "p1",
      dataUrl: "data:image/jpeg;base64,AAAA",
      caption: "",
      createdAt: "",
    },
    { id: "f2", projectId: "p1", dataUrl: "javascript:alert(1)", caption: "", createdAt: "" },
  ],
  libraryActivity: [],
  studioProfile: null,
  meta: [
    { key: "relation-matrix", value: "{}" },
    { key: "seedVersion", value: "9" },
  ],
};

describe("backup file", () => {
  it("round-trips through JSON and keeps only portable settings", () => {
    const file = buildBackup(contents, new Date("2026-11-16T12:00:00Z"));
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.projects[0].name).toBe("Casa Lima");
    expect(parsed.backup.projectNotes).toHaveLength(1);
    // Only real images survive, and copies without photos still load.
    expect(parsed.backup.projectPhotos.map((photo) => photo.id)).toEqual(["f1"]);
    expect(parsed.backup.budgets).toEqual(contents.budgets);
    expect(parsed.backup.checklists).toEqual(contents.checklists);
    expect(parsed.backup.clients).toEqual(contents.clients);
    const {
      projectPhotos: droppedPhotos,
      budgets: droppedBudgets,
      checklists: droppedChecklists,
      clients: droppedClients,
      ...older
    } = file;
    void droppedChecklists;
    void droppedClients;
    void droppedPhotos;
    void droppedBudgets;
    const legacy = parseBackup(JSON.stringify(older));
    expect(legacy.ok && legacy.backup.projectPhotos).toEqual([]);
    expect(legacy.ok && legacy.backup.budgets).toEqual([]);
    expect(legacy.ok && legacy.backup.clients).toEqual([]);
    expect(legacy.ok && legacy.backup.checklists).toEqual([]);
    expect(parsed.backup.meta.map((row) => row.key)).toEqual(["relation-matrix"]);
    expect(describeBackup(parsed.backup)).toContain("1 proyecto(s)");
    expect(backupFileName(new Date("2026-11-16T12:00:00Z"))).toBe("trazzo-copia-2026-11-16.json");
  });

  it("restaura clientes con sus vínculos locales y encola la sincronización", async () => {
    const database = db!;
    try {
      const file = parseBackup(JSON.stringify(buildBackup(contents)));
      if (!file.ok) throw new Error(file.error);
      expect(await importBackup(file.backup, "free")).toEqual({ ok: true });
      const [client] = contents.clients;
      expect((await exportBackup()).clients).toMatchObject([
        { ...client, updatedAt: expect.any(String), syncState: "pending" },
      ]);
      expect(await database.projects.get("p1")).toMatchObject({ clientId: client.id });
      const [queued] = await database.outbox.where("table").equals("clients").toArray();
      expect(queued).toMatchObject({
        op: "upsert",
        payload: { id: client.id, address: client.address, syncState: "pending" },
      });
      const malformed = { ...file.backup, clients: [{ ...client, notes: 25 }] };
      expect(parseBackup(JSON.stringify(malformed)).ok).toBe(false);

      // La restauración tiene que ser posterior incluso si el borrado aún está en la cola.
      await database.clients.update(client.id, { updatedAt: "2099-11-16T00:00:00.000Z" });
      await deleteClient(client.id);
      const deletion = await database.outbox
        .where("table")
        .equals("clients")
        .and(({ op }) => op === "delete")
        .first();
      expect(await importBackup(file.backup, "free")).toEqual({ ok: true });
      const restored = await database.clients.get(client.id);
      expect(Date.parse(restored!.updatedAt)).toBeGreaterThan(Date.parse(deletion!.createdAt));
    } finally {
      await database.delete();
    }
  });

  it("refuses files that are not a TRAZZO backup", () => {
    expect(parseBackup("no es json").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ format: "otro" })).ok).toBe(false);
    expect(parseBackup(JSON.stringify([1, 2])).ok).toBe(false);
    const newer = parseBackup(JSON.stringify({ ...buildBackup(contents), version: 99 }));
    expect(newer.ok).toBe(false);
    const damaged = parseBackup(
      JSON.stringify({ ...buildBackup(contents), projects: [{ name: "sin id" }] }),
    );
    expect(damaged).toEqual({ ok: false, error: "La copia está incompleta o dañada." });
  });

  it("applies the plan's project limit to the merged result", () => {
    const file = buildBackup(contents);
    expect(checkProjectLimit("free", [], file).ok).toBe(true);
    expect(checkProjectLimit("free", ["p1"], file).ok).toBe(true);
    expect(checkProjectLimit("free", ["otro"], file).ok).toBe(false);
    expect(checkProjectLimit("pro", ["otro"], file).ok).toBe(true);
  });
});
