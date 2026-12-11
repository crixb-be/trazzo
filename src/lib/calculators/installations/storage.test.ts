import { describe, expect, it } from "vitest";
import {
  DEFAULT_INSTALLATIONS_STATE,
  parseInstallationsState,
  serializeInstallationsState,
} from "./storage";

describe("persistencia de instalaciones", () => {
  it.each([null, "{", "null", "[]", "123"])("restaura los valores iniciales con %s", (raw) => {
    expect(parseInstallationsState(raw)).toEqual(DEFAULT_INSTALLATIONS_STATE);
  });

  it("sanea por campo y conserva los valores válidos junto a los inválidos", () => {
    const state = parseInstallationsState(
      JSON.stringify({
        activeTab: "desconocida",
        savedAt: "2025-02-30T12:00:00.000Z",
        sanitary: {
          building: { kind: "multifamiliar", lotArea: -1, units: { bedrooms2: 4, bedrooms3: 1.5 } },
          storage: { system: "solo-cisterna", cisternUsefulHeight: "1.5", fireReserveLiters: 50 },
          hunter: { use: "publico", length: -15, counts: { ducha: 3, bide: -2, desconocido: 20 } },
        },
        electrical: {
          area: 0,
          criterion: "conservador",
          feeder: { system: "3f-220", powerFactor: 2, conductor: "otro" },
          loads: [
            { id: "a", kind: "terma", watts: "1500", quantity: 4 },
            { id: "a", kind: "secadora", quantity: -1 },
          ],
        },
      }),
    );
    expect(state.activeTab).toBe("sanitarias");
    expect(state.savedAt).toBeNull();
    expect(state.sanitary).toMatchObject({
      building: { kind: "multifamiliar", lotArea: 180, units: { bedrooms2: 4, bedrooms3: 0 } },
      storage: { system: "solo-cisterna", cisternUsefulHeight: 1.5, fireReserveLiters: 50 },
      hunter: { use: "publico", counts: { ducha: 3 } },
    });
    expect(state.sanitary.hunter.length).toBeUndefined();
    expect(state.electrical).toMatchObject({
      area: 120,
      criterion: "conservador",
      feeder: { system: "3f-220", powerFactor: 0.9, conductor: "NH-80" },
      loads: [
        { id: "a", kind: "terma", label: "Terma", watts: 1500, quantity: 4 },
        { kind: "secadora", label: "Secadora", watts: 5000, quantity: 1 },
      ],
    });
    expect(state.electrical.loads[1].id).not.toBe("a");
  });

  it("recupera las entradas y la pestaña después de serializar", () => {
    const state = structuredClone(DEFAULT_INSTALLATIONS_STATE);
    state.activeTab = "electricas";
    state.savedAt = "2026-12-10T17:34:56.000Z";
    state.sanitary.hunter = { use: "privado", counts: { lavatorio: 2, ducha: 0 }, length: 19.5 };
    state.electrical.loads = [
      { id: "terma-1", kind: "terma", label: "Terma", watts: 2100, quantity: 2 },
    ];
    expect(parseInstallationsState(serializeInstallationsState(state))).toEqual(state);
  });
});
