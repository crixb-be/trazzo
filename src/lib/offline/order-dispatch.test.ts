import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MATERIALS } from "@/data/seed-rne";
import { createOrderItem, type OrderItem } from "@/lib/calculators/dosage/order";
import { db, type Project } from "./db";
import { isOrderSentToProject, sendOrderToProject } from "./order-dispatch";
import { deleteTakeoff } from "./repositories";
import { scheduleSync } from "./sync";

vi.mock("./db", async (load) => {
  const actual = await load<typeof import("./db")>();
  return { ...actual, db: new actual.TrazzoDB("OrderDispatchTests") };
});
vi.mock("./sync", () => ({ scheduleSync: vi.fn() }));

const database = db!;
const project: Project = {
  id: "proyecto-1",
  name: "Obra principal",
  location: "",
  typology: "",
  client: "",
  builtArea: null,
  status: "activo",
  updatedAt: "2026-11-01T00:00:00.000Z",
  syncState: "local",
};
const items = [
  createOrderItem("concreto", "Zapatas", "1 m³", [
    { key: "cemento", quantity: 10.21 },
    { key: "arena-gruesa", quantity: 0.56 },
    { key: "piedra", quantity: 0.57 },
    { key: "agua", quantity: 180 },
  ]),
];

beforeEach(async () => {
  vi.mocked(scheduleSync).mockClear();
  await database.open();
  await database.projects.put(project);
});
afterEach(async () => {
  await database.delete();
});

describe("envío del pedido a Metrados", () => {
  it("guarda tres partidas y encola sus tres actualizaciones", async () => {
    await expect(isOrderSentToProject(project.id, items, MATERIALS)).resolves.toBe(false);
    await expect(sendOrderToProject(project.id, items, MATERIALS)).resolves.toEqual({
      status: "sent",
      projectName: project.name,
      count: 3,
    });

    const rows = await database.takeoffs.where("projectId").equals(project.id).toArray();
    const outbox = await database.outbox.toArray();
    expect(rows).toHaveLength(3);
    expect(outbox).toHaveLength(3);
    for (const row of rows) {
      expect(row.syncState).toBe("pending");
      expect(outbox).toContainEqual(
        expect.objectContaining({
          table: "takeoffs",
          op: "upsert",
          payload: row,
          createdAt: row.updatedAt,
        }),
      );
    }
    expect(scheduleSync).toHaveBeenCalledTimes(1);
  });

  it("bloquea el duplicado al reabrir la base y reconstruir el pedido", async () => {
    await sendOrderToProject(project.id, items, MATERIALS);
    database.close();
    await database.open();
    const restored: OrderItem[] = JSON.parse(JSON.stringify(items));
    const rebuilt = restored.map((item) => ({
      ...item,
      id: "nueva-partida",
      createdAt: "2000-01-01T00:00:00.000Z",
    }));

    await expect(isOrderSentToProject(project.id, rebuilt, MATERIALS)).resolves.toBe(true);
    await expect(sendOrderToProject(project.id, rebuilt, MATERIALS)).resolves.toEqual({
      status: "duplicate",
      projectName: project.name,
    });
    expect(await database.takeoffs.where("projectId").equals(project.id).count()).toBe(3);
    expect(await database.outbox.count()).toBe(3);
    expect(scheduleSync).toHaveBeenCalledTimes(1);
  });

  it("permite enviar al mismo proyecto cuando cambia una cantidad", async () => {
    await sendOrderToProject(project.id, items, MATERIALS);
    const [item] = items;
    const changed = [
      {
        ...item,
        materials: [{ ...item.materials[0], quantity: 10.22 }, ...item.materials.slice(1)],
      },
    ];

    await expect(isOrderSentToProject(project.id, changed, MATERIALS)).resolves.toBe(false);
    await expect(sendOrderToProject(project.id, changed, MATERIALS)).resolves.toMatchObject({
      status: "sent",
      count: 3,
    });
    expect(await database.takeoffs.where("projectId").equals(project.id).count()).toBe(6);
  });

  it("permite enviar el mismo pedido a otro proyecto", async () => {
    const other = { ...project, id: "proyecto-2", name: "Obra secundaria" };
    await database.projects.put(other);
    await sendOrderToProject(project.id, items, MATERIALS);

    await expect(isOrderSentToProject(other.id, items, MATERIALS)).resolves.toBe(false);
    await expect(sendOrderToProject(other.id, items, MATERIALS)).resolves.toEqual({
      status: "sent",
      projectName: other.name,
      count: 3,
    });
    expect(await database.takeoffs.where("projectId").equals(project.id).count()).toBe(3);
    expect(await database.takeoffs.where("projectId").equals(other.id).count()).toBe(3);
  });

  it("permite volver a enviar después de eliminar todas las partidas del envío", async () => {
    await sendOrderToProject(project.id, items, MATERIALS);
    const ids = await database.takeoffs.where("projectId").equals(project.id).primaryKeys();
    await deleteTakeoff(ids[0]);

    await expect(isOrderSentToProject(project.id, items, MATERIALS)).resolves.toBe(true);
    await expect(sendOrderToProject(project.id, items, MATERIALS)).resolves.toMatchObject({
      status: "duplicate",
    });

    for (const id of ids.slice(1)) await deleteTakeoff(id);

    await expect(isOrderSentToProject(project.id, items, MATERIALS)).resolves.toBe(false);
    await expect(sendOrderToProject(project.id, items, MATERIALS)).resolves.toMatchObject({
      status: "sent",
      count: 3,
    });
    expect(await database.takeoffs.where("projectId").equals(project.id).primaryKeys()).toEqual(
      ids,
    );
  });

  it("rechaza el envío si el proyecto no existe", async () => {
    await expect(sendOrderToProject("eliminado", items, MATERIALS)).rejects.toThrow(
      "El proyecto no existe.",
    );
    expect(await database.takeoffs.count()).toBe(0);
    expect(await database.outbox.count()).toBe(0);
    expect(scheduleSync).not.toHaveBeenCalled();
  });

  it("no guarda partidas si el pedido no tiene materiales para enviar", async () => {
    const empty = [createOrderItem("mortero", "Pañete", "", [{ key: "agua", quantity: 5 }])];

    await expect(sendOrderToProject(project.id, empty, MATERIALS)).resolves.toEqual({
      status: "empty",
    });
    await expect(isOrderSentToProject(project.id, empty, MATERIALS)).resolves.toBe(false);
    expect(await database.takeoffs.count()).toBe(0);
    expect(await database.outbox.count()).toBe(0);
    expect(scheduleSync).not.toHaveBeenCalled();
  });

  it("solo guarda un envío cuando llegan dos intentos simultáneos", async () => {
    const results = await Promise.all([
      sendOrderToProject(project.id, items, MATERIALS),
      sendOrderToProject(project.id, items, MATERIALS),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual(["duplicate", "sent"]);
    expect(await database.takeoffs.where("projectId").equals(project.id).count()).toBe(3);
    expect(await database.outbox.count()).toBe(3);
    expect(scheduleSync).toHaveBeenCalledTimes(1);
  });
});
