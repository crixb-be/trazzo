import { describe, expect, it } from "vitest";
import { orderDispatchTakeoffId, orderDispatchTakeoffIds, orderFingerprint } from "./dispatch";
import { createOrderItem } from "./order";

const concrete = createOrderItem("concreto", "Zapatas", "1 m³", [
  { key: "cemento", quantity: 10.21 },
  { key: "arena-gruesa", quantity: 0.56 },
]);
const steel = createOrderItem(
  "acero",
  "Refuerzo",
  "Corte",
  [{ key: "acero-1-2", quantity: 2 }],
  18.4,
);

describe("huella del pedido", () => {
  it("ignora los identificadores, las fechas y el orden de las partidas", () => {
    const items = [concrete, steel];
    const reordered = [steel, concrete].map((item, index) => ({
      ...item,
      id: "nueva-" + index,
      createdAt: "2000-01-01T00:00:00.000Z",
    }));
    const fingerprint = orderFingerprint(items);

    expect(fingerprint).toMatch(/^[0-9a-f]{32}$/);
    expect(orderFingerprint(reordered)).toBe(fingerprint);
  });

  it("cambia al modificar una cantidad, aunque el redondeo se mantenga", () => {
    const changed = {
      ...concrete,
      materials: [{ ...concrete.materials[0], quantity: 10.22 }, concrete.materials[1]],
    };
    expect(orderFingerprint([changed, steel])).not.toBe(orderFingerprint([concrete, steel]));
  });

  it("cambia al agregar o quitar una partida, incluso si está repetida", () => {
    const fingerprint = orderFingerprint([concrete, steel]);
    expect(orderFingerprint([concrete, steel, concrete])).not.toBe(fingerprint);
    expect(orderFingerprint([concrete])).not.toBe(fingerprint);
  });
});

describe("identificadores de partidas enviadas", () => {
  it("genera UUID de versión 8 estables y distintos por proyecto e índice", () => {
    const fingerprint = orderFingerprint([concrete, steel]);
    const ids = orderDispatchTakeoffIds("proyecto-1", fingerprint, 3);
    const others = orderDispatchTakeoffIds("proyecto-2", fingerprint, 3);

    expect(ids).toHaveLength(3);
    for (const id of [...ids, ...others]) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(new Set([...ids, ...others]).size).toBe(6);
    expect(orderDispatchTakeoffIds("proyecto-1", fingerprint, 3)).toEqual(ids);
    expect(orderDispatchTakeoffId("proyecto-1", fingerprint, 1)).toBe(ids[1]);
  });
});
