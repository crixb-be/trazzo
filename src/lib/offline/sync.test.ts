import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type TestSession = { user: { id: string }; access_token: string } | null;
const auth = vi.hoisted(() => ({
  session: null as TestSession,
  fetch: vi.fn<typeof fetch>(),
  configured: true,
}));

vi.hoisted(() => vi.stubGlobal("window", {}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () =>
    auth.configured
      ? {
          auth: {
            getSession: async () => ({ data: { session: auth.session }, error: null }),
          },
        }
      : null,
  createSyncClient: (accessToken: string) =>
    createSupabase("https://cloud.example.test", "test-key", {
      accessToken: async () => accessToken,
      global: { fetch: auth.fetch },
    }),
}));
vi.mock("@/lib/plans/plan-store", () => ({
  loadPlanSnapshot: async () => ({ plan: "free" }),
}));

import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import { PARTIDAS } from "@/data/partidas";
import { MATERIALS } from "@/data/seed-rne";
import { recipePart, rectangularRoomParts, roomPartTakeoffs } from "@/lib/calculators/room";
import { recipeBudgetKey } from "@/lib/projects/budget-schema";
import { db } from "./db";
import { saveProjectBudget, saveRecipeTakeoffs } from "./budgets";
import { saveProjectChecklist } from "./checklists";
import { deleteClient, EMPTY_CLIENT, findQuoteClient, saveClient } from "./clients";
import { addDocument, listDocuments } from "./documents";
import {
  saveProject,
  deleteProject,
  deleteTakeoff,
  saveTakeoff,
  StaleTakeoffError,
} from "./repositories";
import { BACKUP_FORMAT, exportBackup, importBackup, parseBackup } from "./backup";
import { createDefaultFeeInput } from "@/lib/calculators/fees";
import { defaultContractTerms } from "./contract-terms";
import { saveFeeQuote, saveFeeQuoteContract, type FeeQuoteDraft } from "./fee-quotes";
import {
  addProjectPhoto,
  deleteProjectNote,
  saveProjectNote,
  updateProjectPhotoCaption,
} from "./project-hub";
import { deleteSiteLog, saveSiteLog } from "./site-logs";
import { getSyncActivity, getSyncStatus, scheduleSync, startOnlineSync, syncNow } from "./sync";
import { activateWorkspace, GUEST_WORKSPACE, workspaceDbName } from "./workspace";

const ownerId = "10000000-0000-4000-a000-000000000001";
const otherId = "10000000-0000-4000-a000-000000000002";

type CloudRow = Record<string, unknown> & { id: string; updated_at: string };
const database = db!;
let cloud: Map<string, Map<string, CloudRow>>;
let failNextWrite: boolean;
let connection: { onLine: boolean };
let page: EventTarget & { visibilityState: string };
let stop: () => void;

function table(name: string): Map<string, CloudRow> {
  if (!cloud.has(name)) cloud.set(name, new Map());
  return cloud.get(name)!;
}

async function signIn(id = ownerId) {
  auth.session = { user: { id }, access_token: "session-" + id };
  await activateWorkspace(id);
  scheduleSync(0);
}

const draft = {
  name: "Obra en campo",
  location: "Lima",
  typology: "Vivienda",
  status: "activo",
} as const;

beforeEach(async () => {
  Dexie.dependencies.indexedDB = indexedDB;
  Dexie.dependencies.IDBKeyRange = IDBKeyRange;
  await activateWorkspace(GUEST_WORKSPACE);
  cloud = new Map();
  failNextWrite = false;
  connection = { onLine: false };
  page = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", connection);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  auth.session = null;
  auth.configured = true;
  auth.fetch.mockReset().mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const rows = table(url.pathname.split("/").at(-1)!);
    const condition = url.searchParams.get("id");
    if (init?.method === "POST" || init?.method === "PATCH") {
      if (failNextWrite) {
        failNextWrite = false;
        return Response.json({ message: "Sin conexión temporal" }, { status: 503 });
      }
      const patch = JSON.parse(String(init.body)) as CloudRow;
      const id = patch.id ?? condition?.slice(3);
      if (!id) return Response.json({ message: "Falta el identificador" }, { status: 400 });
      const old = rows.get(id);
      const applied =
        (old || init.method === "POST") &&
        (!old || Date.parse(old.updated_at) < Date.parse(patch.updated_at));
      if (applied) rows.set(id, { ...old, ...patch, id });
      if (url.searchParams.get("select") === "id") {
        return Response.json(applied ? [{ id }] : []);
      }
      return new Response(null, { status: 204 });
    }
    const records = [...rows.values()]
      .sort((a, b) => a.id.localeCompare(b.id))
      .filter((row) => {
        if (condition?.startsWith("eq.")) return row.id === condition.slice(3);
        if (condition?.startsWith("gt.")) return row.id > condition.slice(3);
        if (condition?.startsWith("in.")) return condition.slice(4, -1).split(",").includes(row.id);
        return true;
      });
    return Response.json(records.slice(0, Number(url.searchParams.get("limit") ?? 1000)));
  });
  stop = startOnlineSync();
});

afterEach(async () => {
  stop();
  vi.clearAllTimers();
  vi.useRealTimers();
  await activateWorkspace(GUEST_WORKSPACE);
  await database.delete();
  await Dexie.delete(workspaceDbName(ownerId));
  await Dexie.delete(workspaceDbName(otherId));
  vi.unstubAllGlobals();
});

async function waitUntilBackedUp() {
  await vi.waitFor(async () => {
    expect(await database.outbox.count()).toBe(0);
    expect(getSyncActivity().syncing).toBe(false);
    expect((await getSyncStatus()).error).toBeNull();
    expect((await getSyncStatus()).lastSync).not.toBeNull();
  });
}

describe("sincronización con datos de campo", () => {
  it("encola cálculos y fotos de la base anterior al actualizar Dexie", async () => {
    await database.delete();
    const old = new Dexie("TrazzoDB");
    old.version(7).stores({
      projects: "id,updatedAt,syncState",
      takeoffs: "id,projectId,updatedAt,syncState",
      fee_quotes: "id,code,updatedAt,syncState",
      project_notes: "id,projectId,createdAt",
      project_photos: "id,projectId,createdAt",
      project_options: "projectId",
      outbox: "++id,table,createdAt",
    });
    const createdAt = "2026-11-17T13:00:00.000Z";
    try {
      await old.table("project_notes").put({ id: "note", projectId: "site", createdAt });
      await old.table("project_photos").put({ id: "photo", projectId: "site", createdAt });
    } finally {
      old.close();
    }
    await database.open();
    expect(await database.outbox.toArray()).toMatchObject([
      { table: "project_notes", op: "upsert", payload: { id: "note" }, createdAt },
      { table: "project_photos", op: "upsert", payload: { id: "photo" }, createdAt },
    ]);
  });

  it("nunca sincroniza datos sin cuenta, incluso con una sesión disponible", async () => {
    connection.onLine = true;
    auth.session = { user: { id: ownerId }, access_token: "session-owner" };
    await saveProject(draft);
    expect((await syncNow()).status).toBe("signed-out");
    expect(await database.outbox.count()).toBe(1);
    expect(auth.fetch).not.toHaveBeenCalled();
    expect(await database.meta.get("sync:owner")).toBeUndefined();
  });

  it("encola sin conexión y reintenta automáticamente al fallar la primera subida", async () => {
    await signIn();
    const project = await saveProject(draft);
    const note = await saveProjectNote(project.id, {
      kind: "calculo",
      eyebrow: "RNE",
      title: "Pendiente",
      subtitle: "",
      rows: [],
      notes: [],
      disclaimer: "",
    });
    await addProjectPhoto(project.id, "data:image/jpeg;base64,AA==");
    const [photo] = await database.project_photos.toArray();
    await updateProjectPhotoCaption(photo.id, "Frente de obra");
    expect(await database.outbox.count()).toBe(4);
    expect(auth.fetch).not.toHaveBeenCalled();

    failNextWrite = true;
    connection.onLine = true;
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(async () => {
      expect((await getSyncStatus()).error).toBe("Sin conexión temporal");
      expect(getSyncActivity().syncing).toBe(false);
    });
    expect(await database.outbox.count()).toBe(4);
    expect(await database.projects.get(project.id)).toMatchObject({ name: draft.name });

    await vi.advanceTimersByTimeAsync(2_500);
    await waitUntilBackedUp();
    expect(table("projects").get(project.id)).toMatchObject({ name: draft.name, user_id: ownerId });
    expect(table("project_records").get(note.id)).toMatchObject({ kind: "note" });
    expect(table("project_records").get(photo.id)).toMatchObject({
      kind: "photo",
      data: { caption: "Frente de obra" },
    });

    await deleteProjectNote(note.id);
    await syncNow();
    expect(table("project_records").get(note.id)).toMatchObject({
      deleted_at: expect.any(String),
      data: {},
    });
    expect(await database.project_notes.get(note.id)).toBeUndefined();
  });

  it("sincroniza altas, ediciones y borrados de clientes y conserva el vínculo local del proyecto", async () => {
    await signIn();
    const client = await saveClient({
      ...EMPTY_CLIENT,
      name: " Constructora ",
      document: "20123456789",
      address: "Av. Lima 100",
    });
    const project = await saveProject({ ...draft, client: client.name, clientId: client.id });
    expect(await database.clients.get(client.id)).toMatchObject({
      name: "Constructora",
      syncState: "pending",
    });
    expect(await findQuoteClient({ clientName: "", clientId: client.id })).toEqual(client);
    connection.onLine = true;
    expect(await syncNow()).toMatchObject({ status: "ok", sent: 2 });
    expect(table("clients").get(client.id)).toMatchObject({
      user_id: ownerId,
      deleted_at: null,
      data: { address: "Av. Lima 100" },
    });
    expect(table("projects").get(project.id)).not.toHaveProperty("clientId");

    const edited = await saveClient({ ...client, address: "Av. Lima 200" });
    expect(edited.createdAt).toBe(client.createdAt);
    expect(Date.parse(edited.updatedAt)).toBeGreaterThan(Date.parse(client.updatedAt));
    expect(await syncNow()).toMatchObject({ status: "ok", sent: 1 });
    const live = table("clients").get(client.id)!;
    await database.clients.clear();
    const remoteProject = table("projects").get(project.id)!;
    table("projects").set(project.id, {
      ...remoteProject,
      location: "Lima, Perú",
      updated_at: new Date(Date.parse(remoteProject.updated_at) + 1000).toISOString(),
    });
    expect(await syncNow()).toMatchObject({ status: "ok" });
    expect(await database.clients.get(client.id)).toMatchObject({
      address: "Av. Lima 200",
      syncState: "synced",
    });
    expect(await database.projects.get(project.id)).toMatchObject({
      location: "Lima, Perú",
      clientId: client.id,
    });

    await deleteClient(client.id);
    expect(await syncNow()).toMatchObject({ status: "ok", sent: 1 });
    const tombstone = table("clients").get(client.id)!;
    expect(tombstone.deleted_at).toBe(tombstone.updated_at);
    // Simula otro dispositivo con una copia anterior del cliente.
    await database.clients.put({ ...edited, syncState: "synced" });
    expect(await syncNow()).toMatchObject({ status: "ok" });
    expect(await database.clients.get(client.id)).toBeUndefined();
    table("clients").set(client.id, live);
    await syncNow();
    expect(await database.clients.get(client.id)).toBeUndefined();
  });

  it("guarda el metrado de las cuatro partidas del ambiente al generar sus materiales", async () => {
    const project = await saveProject(draft);
    const parts = rectangularRoomParts({ length: 5, width: 3, height: 2.5 });
    const count = await saveRecipeTakeoffs(project.id, parts);
    expect(await database.takeoffs.where("projectId").equals(project.id).count()).toBe(count);
    const budget = await database.budgets.get({ projectId: project.id });
    expect(budget?.items).toMatchObject(
      Object.fromEntries(
        parts.map((part) => [
          recipeBudgetKey(part.chapter, part.name),
          { metrado: part.metrado, unit: "m²" },
        ]),
      ),
    );
  });

  it("mantiene pendiente el metrado de una receta antigua al agregar más materiales", async () => {
    const project = await saveProject(draft);
    const wall = recipePart(
      PARTIDAS.find(({ id }) => id === "muro")!,
      10,
    );
    const key = recipeBudgetKey(wall.chapter, wall.name);
    for (const row of roomPartTakeoffs(wall, MATERIALS)) {
      await saveTakeoff({ ...row, projectId: project.id });
    }
    await saveRecipeTakeoffs(project.id, [wall]);
    const budget = await database.budgets.get({ projectId: project.id });
    const item = budget!.items[key];
    expect(item.metrado).toBeUndefined();

    await saveProjectBudget(project.id, { partidaKey: key, item: { ...item, metrado: 20 } });
    await saveRecipeTakeoffs(project.id, [wall]);
    expect((await database.budgets.get({ projectId: project.id }))?.items[key].metrado).toBe(30);
  });

  it("sincroniza el presupuesto, lo recupera del respaldo y envía su tombstone con el proyecto", async () => {
    await signIn();
    const project = await saveProject(draft);
    const wall = recipePart(
      PARTIDAS.find(({ id }) => id === "muro")!,
      10,
    );
    const key = recipeBudgetKey(wall.chapter, wall.name);
    expect(await saveRecipeTakeoffs(project.id, [wall])).toBe(3);
    const item = {
      yieldPerDay: 9,
      crew: { operario: 1, oficial: 0, peon: 0.5 },
      equipmentPen: 0.8,
      chapter: "Muros",
      startWeek: 2,
      durationWeeks: 3,
    };
    await Promise.all([
      saveProjectBudget(project.id, { settings: { ...DEFAULT_BUDGET_SETTINGS, overheadPct: 15 } }),
      saveProjectBudget(project.id, { partidaKey: key, item }),
      saveRecipeTakeoffs(project.id, [wall]),
    ]);
    const savedItem = { ...item, metrado: 20, unit: "m²" };

    connection.onLine = true;
    expect((await syncNow()).status).toBe("ok");
    const saved = await database.budgets.get({ projectId: project.id });
    expect(saved).toMatchObject({
      overheadPct: 15,
      items: { [key]: savedItem },
      syncState: "synced",
    });
    const cloudBudget = table("project_records").get(project.id)!;
    expect(cloudBudget).toMatchObject({
      kind: "budget",
      project_id: project.id,
      data: { overheadPct: 15, items: { [key]: savedItem } },
    });

    await database.budgets.clear();
    expect((await syncNow()).status).toBe("ok");
    expect(await database.budgets.get(project.id)).toEqual(saved);

    connection.onLine = false;
    const backup = parseBackup(JSON.stringify(await exportBackup()));
    expect(backup.ok).toBe(true);
    if (!backup.ok) return;
    await database.budgets.clear();
    expect(await importBackup(backup.backup, "free")).toEqual({ ok: true });
    expect(await database.budgets.get(project.id)).toMatchObject({
      items: { [key]: savedItem },
      syncState: "pending",
    });
    expect(await database.outbox.where("table").equals("budgets").count()).toBe(1);

    await deleteProject(project.id);
    expect(await database.budgets.get(project.id)).toBeUndefined();
    connection.onLine = true;
    expect((await syncNow()).status).toBe("ok");
    const tombstone = table("project_records").get(project.id)!;
    expect(tombstone).toMatchObject({ kind: "budget", data: {}, deleted_at: expect.any(String) });
    const remoteProject = table("projects").get(project.id)!;
    expect(remoteProject).toMatchObject({ deleted_at: tombstone.deleted_at });

    // A project restored on another device must not revive its older budget.
    table("projects").set(project.id, {
      ...remoteProject,
      updated_at: new Date(Date.parse(remoteProject.updated_at) + 1).toISOString(),
      deleted_at: null,
    });
    table("project_records").set(project.id, cloudBudget);
    expect((await syncNow()).status).toBe("ok");
    expect(await database.projects.get(project.id)).toBeDefined();
    expect(await database.budgets.get(project.id)).toBeUndefined();
  });

  it("sincroniza y restaura el checklist junto al presupuesto y borra los archivos al eliminar el proyecto", async () => {
    await signIn();
    const project = await saveProject(draft);
    await saveProjectBudget(project.id, { settings: DEFAULT_BUDGET_SETTINGS });
    await Promise.all([
      saveProjectChecklist(project.id, { itemId: "ubicacion", checked: true }),
      saveProjectChecklist(project.id, { itemId: "ubicacion", note: "Plano firmado" }),
    ]);
    const file = new File(["plano"], "Plano de ubicación.pdf", { type: "application/pdf" });
    const document = await addDocument(file, { scope: "project", projectId: project.id });
    const libraryDocument = await addDocument(file, { scope: "library" });

    connection.onLine = true;
    expect((await syncNow()).status).toBe("ok");
    const saved = (await database.checklists.get({ projectId: project.id }))!;
    expect(saved.id).not.toBe(project.id);
    expect(saved).toMatchObject({
      checked: { ubicacion: { at: expect.any(String) } },
      notes: { ubicacion: "Plano firmado" },
      syncState: "synced",
    });
    const cloudChecklist = table("project_records").get(saved.id)!;
    expect(cloudChecklist).toMatchObject({ kind: "checklist", project_id: project.id });
    expect(table("project_records").get(project.id)).toMatchObject({ kind: "budget" });
    expect(table("project_records").size).toBe(2);

    await database.checklists.clear();
    expect((await syncNow()).status).toBe("ok");
    expect(await database.checklists.get(saved.id)).toEqual(saved);

    connection.onLine = false;
    const parsed = parseBackup(JSON.stringify(await exportBackup()));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await database.checklists.clear();
    expect(await importBackup(parsed.backup, "free")).toEqual({ ok: true });
    expect(await database.checklists.get(saved.id)).toMatchObject({
      notes: saved.notes,
      checked: saved.checked,
      syncState: "pending",
    });
    await deleteProject(project.id);
    expect(await database.checklists.get(saved.id)).toBeUndefined();
    const [projectDelete, budgetDelete, checklistDelete] = (await database.outbox.toArray()).filter(
      ({ op }) => op === "delete",
    );
    expect([projectDelete, budgetDelete, checklistDelete]).toMatchObject([
      { table: "projects", createdAt: projectDelete.createdAt },
      { table: "budgets", createdAt: projectDelete.createdAt },
      { table: "checklists", createdAt: projectDelete.createdAt },
    ]);
    expect(await database.documents.get(document.id)).toMatchObject({
      trashedAt: projectDelete.createdAt,
    });
    expect(await listDocuments({ scope: "project", projectId: project.id })).toEqual([]);
    expect(await database.documents.get(libraryDocument.id)).toBeDefined();

    connection.onLine = true;
    expect(await syncNow()).toMatchObject({ status: "ok", conflicts: 0 });
    expect(await database.documents.get(document.id)).toBeUndefined();
    expect(await database.meta.get("sync:deleted:projects:" + project.id)).toMatchObject({
      value: projectDelete.createdAt,
    });
    const remoteProject = table("projects").get(project.id)!;
    expect(table("project_records").get(saved.id)).toMatchObject({
      kind: "checklist",
      data: {},
      deleted_at: remoteProject.deleted_at,
    });
    table("projects").set(project.id, {
      ...remoteProject,
      updated_at: new Date(Date.parse(remoteProject.updated_at) + 1).toISOString(),
      deleted_at: null,
    });
    table("project_records").set(saved.id, cloudChecklist);
    expect((await syncNow()).status).toBe("ok");
    expect(await database.projects.get(project.id)).toBeDefined();
    expect(await database.checklists.get(saved.id)).toBeUndefined();
  });

  it.each(["actual", "anterior"])(
    "restaura documentos si se rechaza el borrado con el orden %s de la cola",
    async (order) => {
      await signIn();
      const project = await saveProject(draft);
      const budget = await saveProjectBudget(project.id, { settings: DEFAULT_BUDGET_SETTINGS });
      await saveProjectChecklist(project.id, { itemId: "ubicacion", checked: true });
      const file = new File(["plano"], "Plano de obra.pdf", { type: "application/pdf" });
      const document = await addDocument(file, { scope: "project", projectId: project.id });
      connection.onLine = true;
      expect((await syncNow()).status).toBe("ok");

      await deleteProject(project.id);
      const [projectDelete] = await database.outbox.toArray();
      if (order === "anterior") {
        await database.outbox.delete(projectDelete.id!);
        await database.outbox.add({ ...projectDelete, id: undefined });
      }
      const remoteProject = table("projects").get(project.id)!;
      table("projects").set(project.id, {
        ...remoteProject,
        name: "Edición en otro dispositivo",
        updated_at: new Date(Date.parse(projectDelete.createdAt) + 1).toISOString(),
      });
      auth.fetch.mockClear();

      expect(await syncNow()).toMatchObject({ status: "ok", conflicts: 1, sent: 0, failed: 0 });
      expect(await database.outbox.toArray()).toEqual([]);
      expect(
        auth.fetch.mock.calls.some(
          ([url, init]) =>
            init?.method === "PATCH" && new URL(String(url)).pathname.endsWith("/project_records"),
        ),
      ).toBe(false);
      expect(await database.meta.get("sync:deleted:projects:" + project.id)).toBeUndefined();
      const conflict = await database.meta.get("sync:conflict:projects:" + project.id);
      expect(JSON.parse(conflict!.value)).toEqual({
        table: "projects",
        id: project.id,
        at: projectDelete.createdAt,
        kind: "delete-rejected",
      });
      expect(await database.projects.get(project.id)).toMatchObject({
        name: "Edición en otro dispositivo",
      });
      expect(await database.budgets.get(budget.id)).toMatchObject({ syncState: "synced" });
      expect(await database.checklists.get({ projectId: project.id })).toMatchObject({
        checked: { ubicacion: { at: expect.any(String) } },
        syncState: "synced",
      });
      const [restored] = await listDocuments({ scope: "project", projectId: project.id });
      expect(restored?.id).toBe(document.id);
      expect(restored).not.toHaveProperty("trashedAt");
      expect(await restored?.blob.text()).toBe("plano");
    },
  );

  it.each(["ausente", "borrado"])(
    "confirma el borrado de un proyecto remoto %s",
    async (state) => {
      await signIn();
      const project = await saveProject(draft);
      const file = new File(["plano"], "Plano de obra.pdf", { type: "application/pdf" });
      const document = await addDocument(file, { scope: "project", projectId: project.id });
      connection.onLine = true;
      expect((await syncNow()).status).toBe("ok");

      await deleteProject(project.id);
      const [projectDelete] = await database.outbox.toArray();
      if (state === "ausente") {
        table("projects").delete(project.id);
      } else {
        const deletedAt = new Date(Date.parse(projectDelete.createdAt) + 1).toISOString();
        table("projects").set(project.id, {
          ...table("projects").get(project.id)!,
          updated_at: deletedAt,
          deleted_at: deletedAt,
        });
      }

      expect(await syncNow()).toMatchObject({ status: "ok", conflicts: 0, sent: 1 });
      expect(await database.outbox.count()).toBe(0);
      expect(await database.documents.get(document.id)).toBeUndefined();
      expect(await database.meta.get("sync:deleted:projects:" + project.id)).toBeDefined();
    },
  );

  it("borra inmediatamente los documentos de un proyecto sin cuenta", async () => {
    const project = await saveProject(draft);
    const file = new File(["plano"], "Plano de obra.pdf", { type: "application/pdf" });
    const document = await addDocument(file, { scope: "project", projectId: project.id });

    await deleteProject(project.id);

    expect(await database.documents.get(document.id)).toBeUndefined();
  });

  it("borra los documentos locales cuando recibe un borrado del proyecto desde la nube", async () => {
    await signIn();
    const project = await saveProject(draft);
    const file = new File(["licencia"], "Licencia.pdf", { type: "application/pdf" });
    const document = await addDocument(file, { scope: "project", projectId: project.id });
    connection.onLine = true;
    expect((await syncNow()).status).toBe("ok");
    const deleted = new Date(Date.parse(project.updatedAt) + 1).toISOString();
    table("projects").set(project.id, {
      ...table("projects").get(project.id)!,
      updated_at: deleted,
      deleted_at: deleted,
    });
    expect((await syncNow()).status).toBe("ok");
    expect(await database.projects.get(project.id)).toBeUndefined();
    expect(await database.documents.get(document.id)).toBeUndefined();
    await expect(addDocument(file, { scope: "project", projectId: project.id })).rejects.toThrow(
      "ya no está disponible",
    );
  });

  it("reconcilia ediciones y borrados contra la versión más reciente", async () => {
    await signIn();
    const project = await saveProject(draft);
    connection.onLine = true;
    const newer = new Date(Date.parse(project.updatedAt) + 1).toISOString();
    table("projects").set(project.id, {
      id: project.id,
      name: "Edición en la nube",
      updated_at: newer,
    });
    await syncNow();
    expect(await database.projects.get(project.id)).toMatchObject({ name: "Edición en la nube" });

    const latest = await saveProject({ ...draft, id: project.id, name: "Edición en obra" });
    await syncNow();
    expect(table("projects").get(project.id)).toMatchObject({
      name: latest.name,
      updated_at: latest.updatedAt,
    });

    await deleteProject(project.id);
    await syncNow();
    expect(table("projects").get(project.id)).toMatchObject({ deleted_at: expect.any(String) });
    expect(await database.projects.get(project.id)).toBeUndefined();

    // Another tab can finish a download it started before the deletion.
    table("projects").set(project.id, {
      id: project.id,
      name: latest.name,
      updated_at: latest.updatedAt,
      deleted_at: null,
    });
    await syncNow();
    expect(await database.projects.get(project.id)).toBeUndefined();
  });

  it("protege ediciones de bitácora pendientes y aplica tombstones de visitas independientes", async () => {
    await signIn();
    const project = await saveProject(draft);
    const log = await saveSiteLog({
      projectId: project.id,
      visitType: "visita",
      visitDate: "2026-11-20",
      attendees: "",
      workStatus: "",
      findings: "Original",
      orders: "",
      followUp: "",
      topics: [],
      photos: [],
    });
    connection.onLine = true;
    expect((await syncNow()).status).toBe("ok");
    const remote = table("site_logs").get(log.id)!;
    expect(remote).toMatchObject({
      user_id: ownerId,
      project_id: project.id,
      data: { findings: "Original" },
    });
    await deleteProject(project.id);
    expect((await syncNow()).status).toBe("ok");
    expect(await database.site_logs.get(log.id)).toMatchObject({ syncState: "synced" });

    const edit = await saveSiteLog({ ...log, findings: "Pendiente" });
    failNextWrite = true;
    table("site_logs").set(log.id, {
      ...remote,
      data: { ...log, findings: "Edición remota" },
      updated_at: new Date(Date.parse(edit.updatedAt) + 5).toISOString(),
    });
    expect((await syncNow()).status).toBe("partial");
    expect(await database.site_logs.get(log.id)).toMatchObject({ findings: "Pendiente" });
    expect((await syncNow()).status).toBe("ok");
    expect(await database.site_logs.get(log.id)).toMatchObject({ findings: "Edición remota" });

    await deleteSiteLog(log.id);
    const [logDelete] = await database.outbox.toArray();
    const stale = {
      ...table("site_logs").get(log.id)!,
      updated_at: new Date(Date.parse(logDelete.createdAt) + 1).toISOString(),
    };
    table("site_logs").set(log.id, stale);
    expect(await syncNow()).toMatchObject({ status: "ok", conflicts: 1, failed: 0 });
    expect(await database.outbox.count()).toBe(0);
    expect(await database.site_logs.get(log.id)).toMatchObject({ findings: "Edición remota" });
    expect(await database.meta.get("sync:deleted:site_logs:" + log.id)).toBeUndefined();
    expect(await database.meta.get("sync:conflict:site_logs:" + log.id)).toBeDefined();

    await deleteSiteLog(log.id);
    expect(await syncNow()).toMatchObject({ status: "ok", conflicts: 0 });
    expect(table("site_logs").get(log.id)).toMatchObject({
      deleted_at: expect.any(String),
      data: {},
    });
    table("site_logs").set(log.id, stale);
    await syncNow();
    expect(await database.site_logs.get(log.id)).toBeUndefined();
  });

  it("sincroniza al iniciar sesión o volver al primer plano y protege la cuenta original", async () => {
    await signIn();
    const project = await saveProject(draft);
    connection.onLine = true;
    window.dispatchEvent(new Event("online"));
    await waitUntilBackedUp();
    const remote = table("projects").get(project.id)!;
    table("projects").set(project.id, {
      ...remote,
      name: "Cambio remoto",
      updated_at: new Date(Date.parse(remote.updated_at) + 1).toISOString(),
    });
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(async () =>
      expect(await database.projects.get(project.id)).toMatchObject({ name: "Cambio remoto" }),
    );
    await waitUntilBackedUp();

    auth.session = { user: { id: otherId }, access_token: "another-account" };
    await saveProject({ ...draft, id: project.id, name: "Edición privada" });
    auth.fetch.mockClear();
    expect((await syncNow()).status).toBe("signed-out");
    expect(auth.fetch).not.toHaveBeenCalled();
    expect(getSyncActivity().accountMismatch).toBe(false);
    expect(await database.outbox.count()).toBe(1);
    expect(table("projects").get(project.id)?.name).toBe("Cambio remoto");

    auth.configured = false;
    expect((await syncNow()).status).toBe("not-configured");
    expect(await database.projects.get(project.id)).toMatchObject({ name: "Edición privada" });
  });
});

describe("project details and takeoff edits", () => {
  it("upgrades a v9 database and queues only migrated positive areas", async () => {
    await database.delete();
    const old = new Dexie("TrazzoDB");
    old.version(9).stores({
      projects: "id,updatedAt,syncState",
      project_options: "projectId",
      outbox: "++id,table,createdAt",
    });
    const updatedAt = "2026-11-01T12:00:00.000Z";
    await old.table("projects").bulkPut(
      ["migrated", "empty", "missing"].map((id) => ({
        ...draft,
        id,
        updatedAt,
        syncState: "synced",
      })),
    );
    await old.table("project_options").bulkPut([
      { projectId: "migrated", area: 120.5 },
      { projectId: "empty", area: 0 },
      { projectId: "orphan", area: 73 },
    ]);
    old.close();

    await database.open();
    const row = await database.projects.get("migrated");
    expect(row).toMatchObject({ client: "", builtArea: 120.5, syncState: "pending" });
    expect(row!.updatedAt > updatedAt).toBe(true);
    for (const id of ["empty", "missing"]) {
      expect(await database.projects.get(id)).toMatchObject({
        client: "",
        builtArea: null,
        updatedAt,
        syncState: "synced",
      });
    }
    expect(await database.outbox.toArray()).toMatchObject([
      { table: "projects", op: "upsert", payload: row, createdAt: row!.updatedAt },
    ]);
    expect(database.tables.map((table) => table.name)).not.toContain("project_options");
  });

  it("keeps the client link and contract terms through quote edits, backup restore and cloud sync", async () => {
    await signIn();
    const client = await saveClient({
      ...EMPTY_CLIENT,
      name: "Ana Pérez",
      document: "12345678",
      address: "Av. Perú 101",
    });
    const quoteDraft: FeeQuoteDraft = {
      documentType: "cotizacion",
      projectName: "Casa Cayma",
      clientName: client.name,
      clientId: client.id,
      clientDocument: client.document,
      location: "Cayma",
      signerName: "",
      signerDocument: "",
      input: createDefaultFeeInput(),
      deliverables: [],
      schedule: [],
      payment: { presetId: "custom", installments: [{ label: "Inicio", pct: 100 }] },
      conditions: [],
    };
    const quote = await saveFeeQuote(quoteDraft);
    expect(quote.contract).toBeUndefined();
    const contract = {
      ...defaultContractTerms(quote, undefined, (await findQuoteClient(quote))?.address),
      professionalDocument: "87654321",
      city: "Arequipa",
      generatedAt: new Date().toISOString(),
    };
    const saved = await saveFeeQuoteContract(quote, contract);
    expect(saved.contract).toEqual(contract);
    await expect(saveFeeQuoteContract(quote, { ...contract, city: "Cusco" })).rejects.toThrow(
      "La cotización cambió",
    );

    await saveFeeQuote({ ...quoteDraft, projectName: "Casa Cayma ampliada" }, { id: quote.id });
    const parsed = parseBackup(JSON.stringify(await exportBackup()));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.backup.feeQuotes[0]).toMatchObject({ clientId: client.id, contract });

    await database.fee_quotes.clear();
    await database.outbox.clear();
    expect(await importBackup(parsed.backup, "free")).toEqual({ ok: true });
    expect(await database.fee_quotes.get(quote.id)).toMatchObject({
      projectName: "Casa Cayma ampliada",
      clientId: client.id,
      contract,
    });

    connection.onLine = true;
    const pushed = await syncNow();
    expect(pushed).toMatchObject({ status: "ok", sent: 2 });
    expect(table("fee_quotes").get(quote.id)?.data).toMatchObject({
      clientId: client.id,
      contract,
    });

    await database.fee_quotes.clear();
    expect(await syncNow()).toMatchObject({ status: "ok", pulled: 1 });
    expect(await database.fee_quotes.get(quote.id)).toMatchObject({
      clientId: client.id,
      contract,
      syncState: "synced",
    });
  });

  it("imports legacy backup options into the project and its outbox row", async () => {
    const parsed = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        projects: [{ ...draft, id: "legacy" }],
        projectOptions: [{ projectId: "legacy", area: 115 }],
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error(parsed.error);

    expect(await importBackup(parsed.backup, "free")).toEqual({ ok: true });
    expect(await database.projects.get("legacy")).toMatchObject({ client: "", builtArea: 115 });
    expect(await database.outbox.toArray()).toMatchObject([
      { table: "projects", op: "upsert", payload: { id: "legacy", builtArea: 115 } },
    ]);
  });

  it("rejects edits from a different project and edits to deleted takeoffs", async () => {
    const project = await saveProject(draft);
    const other = await saveProject({ ...draft, name: "Otra obra" });
    const line = await saveTakeoff({
      projectId: project.id,
      partName: "Muro",
      materialCode: "cemento",
      length: 1,
      width: 1,
      height: 0,
      quantity: 1,
      total: 1,
      wastePct: 0,
      unitPricePen: 0,
      subtotalPen: 0,
    });
    await expect(saveTakeoff({ ...line, projectId: other.id })).rejects.toBeInstanceOf(
      StaleTakeoffError,
    );
    expect(await database.takeoffs.get(line.id)).toEqual(line);

    await deleteTakeoff(line.id);
    const count = await database.outbox.count();
    await expect(saveTakeoff(line)).rejects.toBeInstanceOf(StaleTakeoffError);
    expect(await database.takeoffs.get(line.id)).toBeUndefined();
    expect(await database.outbox.count()).toBe(count);
  });

  it("retries an older PostgREST schema once per session without discarding local details", async () => {
    const handle = auth.fetch.getMockImplementation()!;
    const payloads: CloudRow[] = [];
    auth.fetch.mockImplementation(async (input, init) => {
      if (new URL(String(input)).pathname.endsWith("/projects") && init?.method === "POST") {
        const payload = JSON.parse(String(init.body)) as CloudRow;
        payloads.push(payload);
        if ("built_area" in payload || "client" in payload) {
          return Response.json({ code: "PGRST204", message: "Column not found" }, { status: 400 });
        }
      }
      return handle(input, init);
    });
    await signIn();
    const project = await saveProject({ ...draft, client: "Cliente", builtArea: 120 });
    const second = await saveProject({ ...draft, name: "Otro", client: "Otro cliente" });
    connection.onLine = true;
    expect(await syncNow()).toMatchObject({ status: "ok" });
    expect(payloads).toHaveLength(3);
    expect(payloads[0]).toMatchObject({ id: project.id, client: "Cliente", built_area: 120 });
    expect(payloads[1]).toMatchObject({ id: project.id });
    expect(payloads[2]).toMatchObject({ id: second.id });
    for (const payload of payloads.slice(1)) {
      expect(payload).not.toHaveProperty("client");
      expect(payload).not.toHaveProperty("built_area");
    }
    expect(await database.projects.get(project.id)).toMatchObject({
      client: "Cliente",
      builtArea: 120,
    });
  });
});
