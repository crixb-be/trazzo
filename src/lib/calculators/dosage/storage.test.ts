import { describe, expect, it } from "vitest";
import { createOrderItem } from "./order";
import { DEFAULT_DOSAGE_STATE, parseDosageState, serializeDosageState } from "./storage";

const createdAt = "2026-12-10T17:34:56.000Z";

describe("persistencia de dosificación", () => {
  it.each([null, "{", "null", "[]", "123"])("restaura los valores iniciales con %s", (raw) => {
    expect(parseDosageState(raw)).toEqual(DEFAULT_DOSAGE_STATE);
  });

  it("sanea cada campo de forma independiente", () => {
    const longName = "x".repeat(81);
    const state = parseDosageState(
      JSON.stringify({
        activeTab: "desconocida",
        savedAt: "2025-02-30T12:00:00.000Z",
        concrete: {
          fc: "140",
          mode: "volumen",
          volume: 2.4,
          length: -1,
          width: 0,
          height: 0.9,
          elements: 2.5,
          wastePercent: 0,
          label: "  Zapatas  ",
        },
        mortar: {
          use: "asentado",
          ratio: "1:4",
          mode: "bad",
          area: "2",
          thicknessCm: 5,
          wastePercent: 51,
          label: 4,
        },
        masonry: {
          brick: "pandereta",
          bond: "cabeza",
          jointCm: 2,
          wastePercent: 7.5,
          mortarRatio: "1:5",
          label: "  " + longName,
        },
        steel: { bar: "constructor", pieceLength: 0, pieces: 12, wastePercent: 50 },
        order: { id: longName, reference: "  " + longName + "  " },
      }),
    );
    expect(state).toMatchObject({
      activeTab: "concreto",
      savedAt: null,
      concrete: {
        fc: 210,
        mode: "volumen",
        volume: 2.4,
        length: 1,
        width: 1,
        height: 0.9,
        elements: 1,
        wastePercent: 0,
        label: "Zapatas",
      },
      mortar: {
        use: "asentado",
        ratio: "1:4",
        mode: "area",
        area: 10,
        thicknessCm: 5,
        wastePercent: 10,
        label: "",
      },
      masonry: {
        brick: "pandereta",
        bond: "cabeza",
        jointCm: 1.5,
        wastePercent: 7.5,
        mortarRatio: "1:5",
        label: "x".repeat(80),
      },
      steel: { bar: "3/8", pieceLength: 3, pieces: 12, wastePercent: 50 },
      order: { id: "", reference: "x".repeat(80), items: [] },
    });
  });

  it("elimina partidas y materiales malformados y deduplica los identificadores", () => {
    const item = {
      id: "a",
      label: "  Zapatas  ",
      kind: "concreto",
      detail: "1 m³",
      createdAt,
      materials: [
        { key: "cemento", quantity: 9.73 },
        { key: "desconocido", quantity: 1 },
        { key: "agua", quantity: "20" },
        { key: "agua", quantity: -1 },
        { key: "piedra", quantity: null },
        [],
      ],
    };
    const { order } = parseDosageState(
      JSON.stringify({
        order: {
          items: [
            null,
            { ...item, createdAt: "ayer" },
            { ...item, kind: "__proto__" },
            { ...item, materials: [] },
            { ...item, id: "" },
            { ...item, detail: [] },
            item,
            { ...item, label: "x".repeat(85) },
          ],
        },
      }),
    );
    expect(order.items).toEqual([
      { ...item, label: "Zapatas", materials: [item.materials[0]] },
      { ...item, id: "a-", label: "x".repeat(80), materials: [item.materials[0]] },
    ]);
  });

  it.each([
    ["  pedido-1  ", "pedido-1"],
    ["  ", ""],
    [123, ""],
  ])("sanea el identificador del pedido %s", (id, expected) => {
    expect(parseDosageState(JSON.stringify({ order: { id } })).order.id).toBe(expected);
  });

  it("conserva hasta 100 partidas válidas", () => {
    const item = createOrderItem("mortero", "", "1 m³", [{ key: "arena-fina", quantity: 1 }]);
    const items = Array.from({ length: 105 }, (_, index) => ({ ...item, id: "partida-" + index }));
    const parsed = parseDosageState(JSON.stringify({ order: { items: [null, ...items] } }));
    expect(parsed.order.items).toEqual(items.slice(0, 100));
  });

  it("recupera las entradas, la pestaña, la fecha y el pedido después de serializar", () => {
    const state = structuredClone(DEFAULT_DOSAGE_STATE);
    state.activeTab = "acero";
    state.savedAt = createdAt;
    state.concrete.elements = 8;
    state.steel.label = "Vigas";
    state.order.id = "pedido-1";
    state.order.reference = "Casa en Lima";
    state.order.items = [
      createOrderItem(
        "acero",
        "Vigas",
        '10 piezas de 3 m · Ø 3/8"',
        [{ key: "acero-3-8", quantity: 4 }],
        20.16,
        "acero-1",
      ),
    ];
    expect(parseDosageState(serializeDosageState(state))).toEqual(state);
  });
});
