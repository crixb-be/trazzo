import { describe, expect, it } from "vitest";
import { MATERIALS } from "@/data/seed-rne";
import { DOSAGE_TO_CATALOG, orderItemTakeoffs } from "./metrado";
import { createOrderItem } from "./order";
import { MATERIALS as DOSAGE_MATERIALS, type MaterialKey } from "./tables";

describe("envío del pedido a metrados", () => {
  it("mapea cada material comprable a un código con la misma unidad de venta", () => {
    const units: Record<(typeof DOSAGE_MATERIALS)[MaterialKey]["unit"], string | null> = {
      bolsas: "bls",
      "m³": "m3",
      und: "und",
      "varillas de 9 m": "varilla",
      L: null,
    };
    expect(Object.keys(DOSAGE_TO_CATALOG).sort()).toEqual(Object.keys(DOSAGE_MATERIALS).sort());
    for (const key of Object.keys(DOSAGE_MATERIALS) as MaterialKey[]) {
      const code = DOSAGE_TO_CATALOG[key];
      if (key === "agua") {
        expect(code).toBeNull();
      } else {
        expect(MATERIALS.find((material) => material.code === code)?.unit, key).toBe(
          units[DOSAGE_MATERIALS[key].unit],
        );
      }
    }
  });

  it("envía una fila por partida y material con la cantidad redondeada y subtotal en soles", () => {
    const items = [
      createOrderItem("concreto", "Zapatas", "", [
        { key: "cemento", quantity: 1.2 },
        { key: "arena-gruesa", quantity: 1.123 },
        { key: "agua", quantity: 80 },
        { key: "piedra", quantity: 0 },
      ]),
      createOrderItem("acero", "Refuerzo", "", [{ key: "acero-3-4", quantity: 2.4 }]),
      createOrderItem("albanileria", "Muro", "", [{ key: "ladrillo-caravista", quantity: 3.2 }]),
      createOrderItem("concreto", "Columnas", "", [{ key: "cemento", quantity: 0.2 }]),
    ];
    const catalog = MATERIALS.map((material) =>
      material.code === "arena-gruesa" ? { ...material, ref_price_pen: 65.99 } : material,
    );
    const rows = orderItemTakeoffs(items, catalog);

    expect(rows.map(({ materialCode, total }) => [materialCode, total])).toEqual([
      ["cemento-portland-tipo-i", 2],
      ["arena-gruesa", 1.13],
      ["acero-3-4", 3],
      ["ladrillo-caravista", 4],
      ["cemento-portland-tipo-i", 1],
    ]);
    expect(rows[1]).toEqual({
      partName: "Zapatas · Arena gruesa",
      materialCode: "arena-gruesa",
      length: 0,
      width: 0,
      height: 0,
      unitPricePen: 65.99,
      quantity: 1.13,
      total: 1.13,
      wastePct: 0,
      subtotalPen: 74.57,
    });
    expect(rows[2].subtotalPen).toBe(290.31);
    expect(rows[3].subtotalPen).toBe(7.2);
    expect(rows[4].partName).toMatch(/^Columnas · /);
  });

  it("reporta un material faltante y permite omitir agua y líneas en cero", () => {
    const item = createOrderItem("mortero", "Tarrajeo", "", [
      { key: "agua", quantity: 100 },
      { key: "arena-fina", quantity: 0 },
    ]);
    expect(orderItemTakeoffs([item], [])).toEqual([]);
    item.materials.push({ key: "cemento", quantity: 1 });
    expect(() => orderItemTakeoffs([item], [])).toThrow(/cemento-portland-tipo-i/);
  });
});
