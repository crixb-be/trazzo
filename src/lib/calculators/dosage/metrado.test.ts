import { describe, expect, it } from "vitest";
import { MATERIALS } from "@/data/seed-rne";
import { DOSAGE_TO_CATALOG, orderTakeoffs, resolveOrderCatalog } from "./metrado";
import { consolidateOrder, createOrderItem } from "./order";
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

  it("redondea la suma de 1.2 y 0.2 bolsas a 2 bolsas en una sola partida", () => {
    const items = [
      createOrderItem("concreto", "Zapatas", "", [{ key: "cemento", quantity: 1.2 }]),
      createOrderItem("concreto", "Columnas", "", [{ key: "cemento", quantity: 0.2 }]),
    ];
    const cement = MATERIALS.find(({ code }) => code === DOSAGE_TO_CATALOG.cemento)!;

    expect(orderTakeoffs({ id: "pedido-1", reference: "  Obra Grau  ", items }, [cement])).toEqual([
      {
        partName: `Obra Grau · ${cement.name}`,
        materialCode: cement.code,
        length: 0,
        width: 0,
        height: 0,
        unitPricePen: cement.ref_price_pen,
        quantity: 2,
        total: 2,
        wastePct: 0,
        subtotalPen: Math.round(2 * cement.ref_price_pen * 100) / 100,
        source: "dosificacion",
        sourceRef: "pedido-1",
      },
    ]);
  });

  it("usa las cantidades de la lista en un pedido mixto y excluye el agua y los ceros", () => {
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
    const rows = orderTakeoffs({ id: "pedido-1", reference: "", items }, catalog);

    expect(rows).toHaveLength(4);
    expect(
      rows.map(({ materialCode, quantity, total }) => [materialCode, quantity, total]),
    ).toEqual(
      consolidateOrder(items).map(({ key, quantity }) => [
        DOSAGE_TO_CATALOG[key],
        quantity,
        quantity,
      ]),
    );
    expect(rows.find(({ materialCode }) => materialCode === "arena-gruesa")).toMatchObject({
      partName: "Pedido de obra · Arena gruesa",
      unitPricePen: 65.99,
      subtotalPen: 74.57,
    });
  });

  it("reporta un material faltante y permite omitir agua y líneas en cero", () => {
    const item = createOrderItem("mortero", "Tarrajeo", "", [
      { key: "agua", quantity: 100 },
      { key: "arena-fina", quantity: 0 },
    ]);
    const order = { id: "pedido-1", reference: "", items: [item] };
    expect(orderTakeoffs(order, [])).toEqual([]);
    item.materials.push({ key: "cemento", quantity: 1 });
    expect(() => orderTakeoffs(order, [])).toThrow(/cemento-portland-tipo-i/);
  });

  it("prefiere el catálogo local con precio válido y recurre a la semilla cuando falta", () => {
    const cement = MATERIALS.find(({ code }) => code === DOSAGE_TO_CATALOG.cemento)!;
    const sand = MATERIALS.find(({ code }) => code === DOSAGE_TO_CATALOG["arena-gruesa"])!;
    const stone = MATERIALS.find(({ code }) => code === DOSAGE_TO_CATALOG.piedra)!;
    const liveCement = { ...cement, ref_price_pen: 0, name: "Cemento local" };
    const live = [
      liveCement,
      { ...sand, ref_price_pen: NaN },
      { ...stone, ref_price_pen: -1 },
      { ...cement, code: "otro" },
    ];

    expect(resolveOrderCatalog(live, [cement, sand, stone])).toEqual([liveCement, sand, stone]);
    expect(resolveOrderCatalog([])).toContainEqual(cement);
  });
});
