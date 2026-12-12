import { describe, expect, it } from "vitest";
import { calculateConcrete } from "./concrete";
import { consolidateOrder, createOrderItem } from "./order";
import { DEFAULT_DOSAGE_STATE } from "./storage";

describe("lista de pedido de obra", () => {
  it("suma las cantidades crudas antes de redondear las bolsas", () => {
    const { materials } = calculateConcrete({
      ...DEFAULT_DOSAGE_STATE.concrete,
      mode: "volumen",
      volume: 1,
    }).values;
    const items = [
      createOrderItem("concreto", "Zapatas", "1 m³", materials, undefined, "a"),
      createOrderItem("concreto", "Columnas", "1 m³", materials, undefined, "b"),
    ];
    expect(items[0].materials[0].quantity).toBeCloseTo(9.73 * 1.05);
    expect(consolidateOrder(items).map(({ key, quantity }) => [key, quantity])).toEqual([
      ["cemento", 21],
      ["arena-gruesa", 1.1],
      ["piedra", 1.12],
    ]);
    expect(items[0].materials.some(({ key }) => key === "agua")).toBe(true);
  });

  it("respeta el orden de materiales, suma acero por diámetro y omite las líneas en cero", () => {
    const items = [
      createOrderItem("acero", "Refuerzo", "Corte", [{ key: "acero-1", quantity: 2 }], 71.46, "a"),
      createOrderItem(
        "acero",
        "Refuerzo",
        "Corte",
        [{ key: "acero-3-8", quantity: 2 }],
        10.08,
        "b",
      ),
      createOrderItem("acero", "Vigas", "Corte", [{ key: "acero-3-8", quantity: 2 }], 10.08, "c"),
      createOrderItem(
        "albanileria",
        "Muro",
        "Área",
        [
          { key: "agua", quantity: 25 },
          { key: "ladrillo-caravista", quantity: 9.4 },
          { key: "ladrillo-pandereta", quantity: 11 },
          { key: "ladrillo-kk18", quantity: 12 },
          { key: "arena-fina", quantity: 0.024 },
        ],
        undefined,
        "d",
      ),
    ];
    expect(consolidateOrder(items)).toEqual([
      { key: "arena-fina", label: "Arena fina", unit: "m³", quantity: 0.03 },
      { key: "ladrillo-kk18", label: "Ladrillo King Kong 18 huecos", unit: "und", quantity: 12 },
      { key: "ladrillo-pandereta", label: "Ladrillo pandereta", unit: "und", quantity: 11 },
      { key: "ladrillo-caravista", label: "Ladrillo caravista", unit: "und", quantity: 10 },
      {
        key: "acero-3-8",
        label: 'Acero corrugado 3/8"',
        unit: "varillas de 9 m",
        quantity: 4,
        kg: 20.2,
      },
      {
        key: "acero-1",
        label: 'Acero corrugado 1"',
        unit: "varillas de 9 m",
        quantity: 2,
        kg: 71.5,
      },
    ]);
  });

  it("protege contra errores de coma flotante al redondear los agregados", () => {
    const item = createOrderItem("mortero", "Pañete", "Área", [
      { key: "arena-fina", quantity: 0.1 },
      { key: "arena-fina", quantity: 0.2 },
      { key: "arena-gruesa", quantity: 1e-12 },
    ]);
    expect(consolidateOrder([item]).map(({ quantity }) => quantity)).toEqual([0.01, 0.3]);
  });

  it("crea una partida independiente con nombre por defecto y fecha ISO", () => {
    const materials = [{ key: "cemento", quantity: 1.2 }] as const;
    const item = createOrderItem("concreto", "  ", "  1 m³  ", [...materials], undefined, "id-1");
    expect(item).toMatchObject({ id: "id-1", label: "Concreto", detail: "1 m³", materials });
    expect(item.materials[0]).not.toBe(materials[0]);
    expect(new Date(item.createdAt).toISOString()).toBe(item.createdAt);
  });
});
