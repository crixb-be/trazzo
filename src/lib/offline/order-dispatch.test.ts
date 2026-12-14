import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MATERIALS } from "@/data/seed-rne";
import { createOrderItem } from "@/lib/calculators/dosage/order";
import { db, type Project } from "./db";
import { getOrderDispatchStatus, sendOrderToProject } from "./order-dispatch";
import { deleteTakeoff, saveTakeoff } from "./repositories";
import { DELETION_PREFIX } from "./sync-keys";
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
const order = {
  id: "pedido-1",
  reference: "Obra Grau",
  items: [
    createOrderItem("concreto", "Zapatas", "Zapatas", [
      { key: "cemento", quantity: 1.2 },
      { key: "arena-gruesa", quantity: 0.56 },
      { key: "agua", quantity: 180 },
    ]),
    createOrderItem("concreto", "Columnas", "Columnas", [
      { key: "cemento", quantity: 0.2 },
      { key: "piedra", quantity: 0.57 },
    ]),
  ],
};
const cementCode = "cemento-portland-tipo-i";
const changedOrder = {
  ...order,
  items: [
    {
      ...order.items[0],
      materials: [{ key: "cemento" as const, quantity: 3 }, ...order.items[0].materials.slice(1)],
    },
    order.items[1],
  ],
};
const send = (value = order) => sendOrderToProject(project.id, value, MATERIALS);
const status = (value = order) => getOrderDispatchStatus(project.id, value, MATERIALS);
const projectRows = () => database.takeoffs.where("projectId").equals(project.id).toArray();

beforeEach(async () => {
  vi.mocked(scheduleSync).mockClear();
  await database.open();
  await database.projects.put(project);
});
afterEach(async () => {
  await database.delete();
});

describe("envío del pedido a Metrados", () => {
  it("guarda una partida por material y encola sus actualizaciones", async () => {
    await expect(status()).resolves.toBe("new");
    await expect(send()).resolves.toEqual({
      status: "sent",
      projectName: project.name,
      count: 3,
    });

    const rows = await projectRows();
    const outbox = await database.outbox.toArray();
    expect(rows).toHaveLength(3);
    expect(outbox).toHaveLength(3);
    for (const row of rows) {
      expect(row).toMatchObject({
        syncState: "pending",
        source: "dosificacion",
        sourceRef: order.id,
      });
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

  it("reconoce el mismo pedido al reabrir la base y no encola otro envío", async () => {
    await send();
    database.close();
    await database.open();
    const restored = structuredClone(order);

    await expect(status(restored)).resolves.toBe("current");
    await expect(send(restored)).resolves.toEqual({
      status: "unchanged",
      projectName: project.name,
      count: 3,
    });
    expect(await database.outbox.count()).toBe(3);
    expect(scheduleSync).toHaveBeenCalledTimes(1);
  });

  it("actualiza la cantidad en la misma fila y conserva el precio editado", async () => {
    await send();
    const before = await projectRows();
    const {
      source: _source,
      sourceRef: _sourceRef,
      ...cement
    } = before.find(({ materialCode }) => materialCode === cementCode)!;
    await saveTakeoff({ ...cement, unitPricePen: 41.5, subtotalPen: 83 });
    expect(await database.takeoffs.get(cement.id)).toMatchObject({
      source: "dosificacion",
      sourceRef: order.id,
    });
    await database.outbox.clear();

    await expect(status(changedOrder)).resolves.toBe("outdated");
    await expect(send(changedOrder)).resolves.toMatchObject({ status: "updated", count: 3 });
    await expect(status(changedOrder)).resolves.toBe("current");
    expect((await projectRows()).map(({ id }) => id)).toEqual(before.map(({ id }) => id));
    expect(await database.takeoffs.get(cement.id)).toMatchObject({
      quantity: 4,
      total: 4,
      unitPricePen: 41.5,
      subtotalPen: 166,
    });
    expect(await database.outbox.count()).toBe(1);
  });

  it("actualiza el nombre de la partida cuando cambia la referencia", async () => {
    await send();
    const renamed = { ...order, reference: "Callao" };
    await expect(status(renamed)).resolves.toBe("outdated");
    await expect(send(renamed)).resolves.toMatchObject({ status: "updated", count: 3 });
    expect((await projectRows()).every(({ partName }) => partName.startsWith("Callao · "))).toBe(
      true,
    );
  });

  it("elimina la fila del material que dejó de aparecer al quitar una partida", async () => {
    await send();
    const stone = (await projectRows()).find(
      ({ materialCode }) => materialCode === "piedra-chancada-1-2",
    )!;
    const reduced = { ...order, items: order.items.slice(0, 1) };

    await expect(status(reduced)).resolves.toBe("outdated");
    await expect(send(reduced)).resolves.toMatchObject({ status: "updated", count: 2 });
    expect(await database.takeoffs.get(stone.id)).toBeUndefined();
    expect(await database.outbox.toArray()).toContainEqual(
      expect.objectContaining({
        table: "takeoffs",
        op: "delete",
        payload: { id: stone.id },
      }),
    );
    await expect(status(reduced)).resolves.toBe("current");
  });

  it.each([false, true])("repone una fila eliminada (borrado sincronizado: %s)", async (synced) => {
    await send();
    const [row] = await projectRows();
    await database.takeoffs.update(row.id, { updatedAt: "2099-12-14T00:00:00.000Z" });
    await deleteTakeoff(row.id);
    const [deletion] = await database.outbox.filter(({ op }) => op === "delete").toArray();
    if (synced) {
      await database.meta.put({
        key: DELETION_PREFIX + "takeoffs:" + row.id,
        value: deletion.createdAt,
      });
      await database.outbox.clear();
    }

    await expect(status()).resolves.toBe("outdated");
    await expect(send()).resolves.toMatchObject({ status: "updated", count: 3 });
    expect(await projectRows()).toHaveLength(3);
    const restored = await database.takeoffs.get(row.id);
    expect(restored).toMatchObject({ source: "dosificacion", sourceRef: order.id });
    expect(restored!.updatedAt > deletion.createdAt).toBe(true);
    await expect(status()).resolves.toBe("current");
  });

  it("reemplaza las filas antiguas de v1.2.0 incluso si faltan algunas", async () => {
    // IDs de v1.2.0 para las cuatro filas originales del pedido.
    const legacyIds = [
      "25effe34-c7d2-8799-a2d5-d0e760b5eb9c",
      "fdd27632-b1dc-8d7f-bb05-30668f414901",
      "e8f33197-6ecc-8cc2-8394-82c1c4af1675",
      "5d471c71-f11a-89a4-8d43-0b4e6a6e6eaa",
    ];
    const legacy = legacyIds.slice(1).map((id) => ({
      id,
      projectId: project.id,
      partName: "Partida de v1.2.0",
      materialCode: cementCode,
      quantity: 1,
      total: 1,
      length: 0,
      width: 0,
      height: 0,
      wastePct: 0,
      subtotalPen: 10,
      updatedAt: project.updatedAt,
      syncState: "synced" as const,
    }));
    await database.takeoffs.bulkPut(legacy);

    await expect(status({ ...order, id: "" })).resolves.toBe("outdated");
    await expect(send()).resolves.toMatchObject({ status: "updated", count: 3 });
    expect(await projectRows()).toHaveLength(3);
    expect((await database.takeoffs.bulkGet(legacyIds)).every((row) => row === undefined)).toBe(
      true,
    );
    expect(await database.outbox.filter(({ op }) => op === "delete").count()).toBe(3);
    await expect(status()).resolves.toBe("current");
  });

  it("deja intactas las filas de otro pedido, otro proyecto y una copia sin referencia", async () => {
    const other = { ...project, id: "proyecto-2", name: "Obra secundaria" };
    const otherOrder = { ...order, id: "pedido-2" };
    await database.projects.put(other);
    await send();
    await send(otherOrder);
    await sendOrderToProject(other.id, order, MATERIALS);
    const linked = (await projectRows()).find(({ sourceRef }) => sourceRef === order.id)!;
    await saveTakeoff({ ...linked, id: undefined, sourceRef: undefined });
    const unrelated = (await database.takeoffs.toArray()).filter(
      ({ projectId, sourceRef }) => projectId !== project.id || sourceRef !== order.id,
    );

    await send(changedOrder);
    expect(unrelated).toHaveLength(7);
    expect(await database.takeoffs.bulkGet(unrelated.map(({ id }) => id))).toEqual(unrelated);
  });

  it("rechaza envíos sin identificador del pedido o sin proyecto", async () => {
    await expect(send({ ...order, id: "" })).rejects.toThrow(
      "El pedido no tiene un identificador.",
    );
    await expect(sendOrderToProject("eliminado", order, MATERIALS)).rejects.toThrow(
      "El proyecto no existe.",
    );
    expect(await database.takeoffs.count()).toBe(0);
    expect(await database.outbox.count()).toBe(0);
    expect(scheduleSync).not.toHaveBeenCalled();
  });

  it("no guarda partidas si el pedido no tiene materiales para enviar", async () => {
    const empty = {
      ...order,
      items: [createOrderItem("mortero", "Pañete", "", [{ key: "agua", quantity: 5 }])],
    };

    await expect(send(empty)).resolves.toEqual({ status: "empty" });
    await expect(status(empty)).resolves.toBe("empty");
    expect(await database.takeoffs.count()).toBe(0);
    expect(await database.outbox.count()).toBe(0);
    expect(scheduleSync).not.toHaveBeenCalled();
  });

  it("solo guarda un envío cuando llegan dos intentos simultáneos", async () => {
    const results = await Promise.all([send(), send()]);

    expect(results.map(({ status }) => status).sort()).toEqual(["sent", "unchanged"]);
    expect(await projectRows()).toHaveLength(3);
    expect(await database.outbox.count()).toBe(3);
    expect(scheduleSync).toHaveBeenCalledTimes(1);
  });
});
