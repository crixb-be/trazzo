import { describe, expect, it } from "vitest";
import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import type { Client, Project, ProjectBudget, Takeoff } from "./db";
import {
  describeSyncResult,
  clientToRow,
  rowToClient,
  versionFromRow,
  planPull,
  projectToRow,
  recordToRow,
  rowToBudget,
  rowToProject,
  rowToTakeoff,
  takeoffToRow,
} from "./sync-mappers";

const project: Project = {
  id: "p1",
  name: "Casa Miraflores",
  location: "Lima",
  typology: "Vivienda",
  client: "Constructora",
  builtArea: 122.5,
  status: "activo",
  updatedAt: "2026-06-01T10:00:00.000Z",
  syncState: "pending",
};

const takeoff: Takeoff = {
  id: "t1",
  projectId: "p1",
  partName: "Muro de soga",
  materialCode: "ladrillo-king-kong-18",
  length: 4,
  width: 2.4,
  height: 0,
  quantity: 9.6,
  wastePct: 5,
  total: 394,
  subtotalPen: 551.6,
  unitPricePen: 1.4,
  updatedAt: "2026-06-01T10:05:00.000Z",
  syncState: "pending",
};

describe("sync mappers", () => {
  it("sends projects with the owner and snake_case columns only", () => {
    expect(projectToRow({ ...project, clientId: "local-only" }, "user-1")).toEqual({
      id: "p1",
      user_id: "user-1",
      name: "Casa Miraflores",
      location: "Lima",
      typology: "Vivienda",
      client: "Constructora",
      built_area: 122.5,
      status: "activo",
      updated_at: "2026-06-01T10:00:00.000Z",
    });
  });

  it("mapea clientes con los datos y la versión del servidor, incluidos tombstones", () => {
    const client: Client = {
      id: "c229e191-c4b4-42f4-b334-a2e4eaf04c14",
      name: "Constructora",
      document: "20123456789",
      email: "",
      phone: "",
      address: "Lima",
      notes: "",
      createdAt: project.updatedAt,
      updatedAt: project.updatedAt,
      syncState: "pending",
    };
    const row = clientToRow(client, "user-1");
    expect(row).toEqual({
      id: client.id,
      user_id: "user-1",
      data: client,
      updated_at: client.updatedAt,
    });
    const updated_at = "2026-06-01T10:07:00+00:00";
    expect(rowToClient({ ...row, updated_at })).toEqual({
      ...client,
      updatedAt: updated_at,
      syncState: "synced",
    });
    expect(rowToClient({ ...row, data: {} })).toBeNull();
    expect(
      versionFromRow({ ...row, updated_at, deleted_at: updated_at, data: {} }, rowToClient),
    ).toEqual({
      id: client.id,
      updatedAt: updated_at,
      record: null,
    });
  });

  it("sends takeoffs without local-only fields", () => {
    const row = takeoffToRow(takeoff);
    expect(row).toMatchObject({ project_id: "p1", part_name: "Muro de soga", unit_price_pen: 1.4 });
    expect(row).not.toHaveProperty("syncState");
    expect(row).not.toHaveProperty("projectId");
    expect(row).not.toHaveProperty("source");
    expect(row).not.toHaveProperty("source_ref");
  });

  it.each(["dosificacion", "materiales", "receta"] as const)(
    "round-trips takeoff source %s",
    (source) => {
      const sourced = { ...takeoff, source, sourceRef: "pedido-1" };
      const row = takeoffToRow(sourced);
      expect(row).toMatchObject({ source, source_ref: "pedido-1" });
      expect(rowToTakeoff(row)).toEqual({ ...sourced, syncState: "synced" });
    },
  );

  it("ignores invalid remote sources and empty references", () => {
    const mapped = rowToTakeoff({ ...takeoffToRow(takeoff), source: "manual", source_ref: " " });
    expect(mapped).not.toHaveProperty("source");
    expect(mapped).not.toHaveProperty("sourceRef");
  });

  it("round-trips a project and a takeoff as synced records", () => {
    expect(rowToProject(projectToRow(project, "user-1"))).toEqual({
      ...project,
      syncState: "synced",
    });
    expect(rowToTakeoff(takeoffToRow(takeoff))).toEqual({ ...takeoff, syncState: "synced" });
  });

  it("round-trips a budget JSON project record and takes identity and version from the row", () => {
    const budget: ProjectBudget = {
      ...DEFAULT_BUDGET_SETTINGS,
      id: "b1",
      projectId: project.id,
      items: {
        "[Albañilería] Muro de ladrillo": {
          metrado: 10,
          unit: "m²",
          yieldPerDay: 10,
          crew: { operario: 1, oficial: 0, peon: 0.5 },
          equipmentPen: 2,
          chapter: "Albañilería",
          startWeek: 2,
          durationWeeks: 3,
        },
      },
      updatedAt: takeoff.updatedAt,
      syncState: "pending",
    };
    const row = recordToRow(budget, "budget");
    expect(row).toEqual({
      id: "b1",
      project_id: project.id,
      kind: "budget",
      data: budget,
      updated_at: takeoff.updatedAt,
    });
    expect(rowToBudget(row)).toEqual({ ...budget, syncState: "synced" });
    expect(rowToBudget({ ...row, data: { ...budget, wages: null } })).toBeNull();
  });

  it("reads numeric columns that arrive as strings and rejects rows without id", () => {
    expect(
      rowToTakeoff({ id: "t2", project_id: "p1", length: "3.50", subtotal_pen: "12.30" }),
    ).toMatchObject({ length: 3.5, subtotalPen: 12.3 });
    expect(rowToProject({ name: "sin id" })).toBeNull();
    expect(rowToProject({ id: "p1", client: 42, built_area: "-1" })).toMatchObject({
      client: "",
      builtArea: null,
    });
    expect(rowToProject({ id: "p1", client: "Cliente", built_area: "120.50" })).toMatchObject({
      client: "Cliente",
      builtArea: 120.5,
    });
    expect(rowToProject({ id: "p1" })).toMatchObject({ client: "", builtArea: null });
  });
});

describe("planPull", () => {
  const old = "2026-06-01T10:00:00Z";
  const recent = "2026-06-01T10:05:00Z";
  const local = [{ ...project, updatedAt: recent }];
  const version = (updatedAt: string) => ({
    id: project.id,
    updatedAt,
    record: { ...project, name: "Nube", updatedAt },
  });

  it("never removes a record just because it was not returned", () => {
    expect(planPull([{ ...local[0], syncState: "synced" }], [], new Set()).remove).toEqual([]);
  });

  it("preserves a newer local version and pending edits or deletions", () => {
    expect(planPull(local, [version(old)], new Set()).put).toEqual([]);
    expect(planPull(local, [version(recent)], new Set([project.id])).put).toEqual([]);
    expect(planPull([], [version(recent)], new Set([project.id])).put).toEqual([]);
    expect(planPull([{ ...project, updatedAt: old }], [version(recent)], new Set()).put).toEqual([
      version(recent).record,
    ]);
  });

  it("honors only a current, explicit tombstone", () => {
    const tombstone = { ...version(recent), record: null };
    expect(planPull(local, [tombstone], new Set()).remove).toEqual([project.id]);
    expect(planPull(local, [{ ...tombstone, updatedAt: old }], new Set()).remove).toEqual([]);
    expect(planPull(local, [tombstone], new Set([project.id])).remove).toEqual([]);
  });
});

describe("describeSyncResult", () => {
  const base = { sent: 0, failed: 0, pulled: 0, error: null };

  it("never reports success when nothing reached the cloud", () => {
    expect(describeSyncResult({ ...base, status: "signed-out" })).toMatch(/Inicia sesión/);
    expect(describeSyncResult({ ...base, status: "not-configured" })).toMatch(/este dispositivo/);
    expect(describeSyncResult({ ...base, status: "offline" })).toMatch(/Sin conexión/);
  });

  it("reports partial failures and real totals", () => {
    expect(describeSyncResult({ ...base, status: "partial", sent: 2, failed: 1 })).toMatch(
      /2 cambios y 1 quedaron pendientes/,
    );
    expect(describeSyncResult({ ...base, status: "ok", sent: 3, pulled: 5 })).toMatch(
      /3 cambios enviados y 5 registros/,
    );
    expect(describeSyncResult({ ...base, status: "ok" })).toBe("Todo está al día.");
  });
});
