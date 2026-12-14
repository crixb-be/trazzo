import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportBackup, importBackup } from "./backup";
import { db, TrazzoDB } from "./db";
import { saveProject } from "./repositories";
import {
  addDocument,
  deleteDocument,
  listDocuments,
  MAX_DOCUMENT_BYTES,
  renameDocument,
} from "./documents";

vi.mock("./db", async (load) => {
  const actual = await load<typeof import("./db")>();
  return { ...actual, db: new actual.TrazzoDB("DocumentTests") };
});
vi.mock("./sync", () => ({ scheduleSync: vi.fn() }));

const database = db!;
const library = { scope: "library" } as const;
const file = (name = "Ordenanza.pdf", type = "application/pdf") =>
  new File(["archivo"], name, { type });

beforeEach(async () => {
  await database.open();
});
afterEach(async () => {
  await database.delete();
});

describe("documentos locales", () => {
  it("guarda el archivo y filtra por ámbito, proyecto y norma", async () => {
    const tagged = await addDocument(file(), { ...library, normCode: "A.020" });
    const untagged = await addDocument(file("Parámetros.webp", "image/webp"), library);
    const { id } = await saveProject({
      name: "Obra",
      location: "",
      typology: "",
      status: "activo",
    });
    const project = await addDocument(file(), {
      scope: "project",
      projectId: id,
      normCode: "A.020",
      tags: ["municipal"],
    });
    expect((await listDocuments({ ...library, normCode: "A.020" })).map(({ id }) => id)).toEqual([
      tagged.id,
    ]);
    expect(new Set((await listDocuments(library)).map(({ id }) => id))).toEqual(
      new Set([tagged.id, untagged.id]),
    );
    expect(await listDocuments({ scope: "project", projectId: "otra" })).toEqual([]);
    expect(await listDocuments({ scope: "project", projectId: id, normCode: "A.010" })).toEqual([]);
    expect(
      await listDocuments({ scope: "project", projectId: id, normCode: "A.020" }),
    ).toMatchObject([{ id: project.id, tags: ["municipal"] }]);
    const saved = await database.documents.get(tagged.id);
    expect(saved?.blob.type).toBe("application/pdf");
    expect(await saved?.blob.text()).toBe("archivo");
  });

  it("excluye documentos en papelera de los listados y de la copia", async () => {
    const project = await saveProject({ name: "Obra", location: "", typology: "", status: "activo" });
    const projectDocument = await addDocument(file("Plano en papelera.pdf"), {
      scope: "project",
      projectId: project.id,
      normCode: "A.020",
    });
    const libraryDocument = await addDocument(file("Norma en papelera.pdf"), {
      ...library,
      normCode: "A.020",
    });
    const trashedAt = new Date().toISOString();
    await database.documents.bulkUpdate([
      { key: projectDocument.id, changes: { trashedAt } },
      { key: libraryDocument.id, changes: { trashedAt } },
    ]);

    expect(await listDocuments({ scope: "project" })).toEqual([]);
    expect(await listDocuments({ scope: "project", projectId: project.id })).toEqual([]);
    expect(await listDocuments({ ...library, normCode: "A.020" })).toEqual([]);
    const backup = await exportBackup();
    expect(backup).not.toHaveProperty("documents");
    expect(JSON.stringify(backup)).not.toContain("en papelera.pdf");
    expect(await database.documents.count()).toBe(2);
  });

  it("renombra y elimina sin crear operaciones de sincronización ni incluir blobs en la copia", async () => {
    const original = await addDocument(file(), library);
    await renameDocument(original.id, "  Ordenanza de Lima.pdf  ");
    expect(await listDocuments(library)).toMatchObject([
      { name: "Ordenanza de Lima.pdf", createdAt: original.createdAt },
    ]);
    const backup = await exportBackup();
    expect(backup).not.toHaveProperty("documents");
    expect(JSON.stringify(backup)).not.toContain("Ordenanza de Lima.pdf");
    expect(await importBackup(backup, "free")).toEqual({ ok: true });
    expect(await database.documents.count()).toBe(1);
    expect(await database.outbox.count()).toBe(0);
    await deleteDocument(original.id);
    await expect(renameDocument(original.id, "Otro.pdf")).rejects.toThrow("ya no está disponible");
    expect(await listDocuments(library)).toEqual([]);
  });

  it("rechaza archivos vacíos, formatos inválidos y archivos mayores a 25 MB", async () => {
    await expect(addDocument(file("imagen.svg", "image/svg+xml"), library)).rejects.toThrow(
      "JPG, PNG o WebP",
    );
    await expect(
      addDocument(new File([], "vacío.pdf", { type: "application/pdf" }), library),
    ).rejects.toThrow("vacío");
    const large = new File([new Uint8Array(MAX_DOCUMENT_BYTES + 1)], "grande.pdf", {
      type: "application/pdf",
    });
    await expect(addDocument(large, library)).rejects.toThrow("25 MB");
    expect(await database.documents.count()).toBe(0);
  });

  it.each([10, 11, 12, 13])(
    "agrega clientes al actualizar una base v%s y conserva los índices existentes",
    async (version) => {
      const name = "DocumentUpgradeTests";
      const previousSchema = Object.fromEntries(
        database.tables
          .filter(
            ({ name }) =>
              name !== "clients" &&
              (version >= 13 || name !== "checklists") &&
              (version >= 12 || name !== "budgets") &&
              (version >= 11 || name !== "documents"),
          )
          .map(({ name, schema }) => [
            name,
            [schema.primKey.src, ...schema.indexes.map(({ src }) => src)].join(","),
          ]),
      );
      const legacy = new Dexie(name);
      legacy.version(version).stores(previousSchema);
      const upgraded = new TrazzoDB(name);
      try {
        await legacy.table("meta").put({ key: "seedVersion", value: "10" });
        legacy.close();
        await upgraded.open();
        expect(upgraded.verno).toBe(14);
        expect(upgraded.clients.schema.primKey.name).toBe("id");
        expect(upgraded.clients.schema.indexes.map(({ name }) => name)).toEqual([
          "updatedAt",
          "syncState",
        ]);
        expect(upgraded.checklists.schema.primKey.name).toBe("id");
        expect(upgraded.checklists.schema.indexes.map(({ src }) => src)).toEqual([
          "&projectId",
          "updatedAt",
          "syncState",
        ]);
        expect(upgraded.budgets.schema.primKey.name).toBe("id");
        expect(upgraded.budgets.schema.indexes.map(({ src }) => src)).toEqual([
          "&projectId",
          "updatedAt",
          "syncState",
        ]);
        expect(await upgraded.meta.get("seedVersion")).toEqual({ key: "seedVersion", value: "10" });
        expect(upgraded.documents.schema.primKey.name).toBe("id");
        expect(upgraded.documents.schema.indexes.map(({ name }) => name)).toEqual([
          "scope",
          "projectId",
          "normCode",
          "createdAt",
        ]);
      } finally {
        legacy.close();
        await upgraded.delete();
      }
    },
  );
});
