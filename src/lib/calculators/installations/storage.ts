import { isFiniteNonNegative } from "../types";
import {
  DEFAULT_FEEDER_OPTIONS,
  CONDUCTOR_TYPES,
  LOAD_PRESETS,
  SUPPLY_SYSTEMS,
  type LoadKind,
} from "./electrical-tables";
import type { DemandCriterion, FeederInput, FixedLoad } from "./electrical";
import {
  DEFAULT_STORAGE_OPTIONS,
  type DailyDemandInput,
  type HunterInput,
  type StorageOptions,
} from "./sanitary";
import {
  APARTMENT_DEMAND_ROWS,
  DAILY_DEMAND_REFS,
  HUNTER_FIXTURES,
  type BedroomCount,
} from "./sanitary-tables";

export const INSTALLATIONS_STORAGE_KEY = "trazzo-instalaciones-v1";

export interface InstallationsState {
  activeTab: "sanitarias" | "electricas";
  sanitary: {
    building: {
      kind: DailyDemandInput["kind"];
      lotArea: number;
      usefulArea: number;
      diningArea: number;
      units: Record<BedroomCount, number>;
    };
    storage: Required<StorageOptions>;
    hunter: HunterInput;
  };
  electrical: {
    area: number;
    criterion: DemandCriterion;
    loads: FixedLoad[];
    feeder: Required<Omit<FeederInput, "maxDemandW">>;
  };
  savedAt: string | null;
}

export const DEFAULT_INSTALLATIONS_STATE: InstallationsState = {
  activeTab: "sanitarias",
  sanitary: {
    building: {
      kind: "unifamiliar",
      lotArea: 180,
      usefulArea: 100,
      diningArea: 40,
      units: { bedrooms1: 0, bedrooms2: 0, bedrooms3: 0, bedrooms4: 0, bedrooms5: 0 },
    },
    storage: DEFAULT_STORAGE_OPTIONS,
    hunter: {
      use: "privado",
      // Vivienda típica: un baño completo, cocina y lavandería.
      counts: {
        "inodoro-tanque": 1,
        lavatorio: 1,
        ducha: 1,
        "lavadero-cocina": 1,
        "lavadero-ropa": 1,
      },
    },
  },
  electrical: { area: 120, criterion: "cne", loads: [], feeder: DEFAULT_FEEDER_OPTIONS },
  savedAt: null,
};

function record(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

function numeric(input: unknown, fallback: number, minimum = 0, maximum = Infinity): number {
  return typeof input === "number" &&
    isFiniteNonNegative(input) &&
    input >= minimum &&
    input <= maximum
    ? input
    : fallback;
}

function integer(input: unknown, fallback: number, minimum = 0): number {
  return typeof input === "number" && Number.isSafeInteger(input) && input >= minimum
    ? input
    : fallback;
}

function enumKey<T extends Record<string, unknown>>(values: T, input: unknown): input is keyof T {
  return typeof input === "string" && Object.hasOwn(values, input);
}

function parseLoads(input: unknown): FixedLoad[] {
  if (!Array.isArray(input)) return [];
  const ids = new Set<string>();
  const loads: FixedLoad[] = [];
  for (const [index, value] of input.entries()) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const load = record(value);
    const kind: LoadKind = enumKey(LOAD_PRESETS, load.kind) ? load.kind : "otra";
    let id = typeof load.id === "string" && load.id.trim() ? load.id : `carga-${index + 1}`;
    while (ids.has(id)) id += "-";
    ids.add(id);
    loads.push({
      id,
      kind,
      label:
        typeof load.label === "string" && load.label.trim() ? load.label : LOAD_PRESETS[kind].label,
      watts: numeric(load.watts, LOAD_PRESETS[kind].watts, Number.MIN_VALUE),
      quantity: integer(load.quantity, 1, 1),
    });
  }
  return loads;
}

function parseTimestamp(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const time = Date.parse(input);
  const canonical = input.replace(/T(\d{2}:\d{2}:\d{2})Z$/, "T$1.000Z");
  return Number.isFinite(time) && new Date(time).toISOString() === canonical ? input : null;
}

export function parseInstallationsState(raw: string | null): InstallationsState {
  const defaults = DEFAULT_INSTALLATIONS_STATE;
  try {
    const state = record(JSON.parse(raw ?? "{}"));
    const sanitary = record(state.sanitary);
    const building = record(sanitary.building);
    const { units: defaultUnits, ...defaultBuilding } = defaults.sanitary.building;
    const units = { ...defaultUnits };
    const rawUnits = record(building.units);
    for (const [key] of APARTMENT_DEMAND_ROWS)
      units[key] = integer(rawUnits[key], defaultUnits[key]);

    const storage = record(sanitary.storage);
    const storageSystem = storage.system;
    const hunter = record(sanitary.hunter);
    const counts =
      hunter.counts === undefined
        ? (defaults.sanitary.hunter.counts as Record<string, unknown>)
        : record(hunter.counts);
    const hunterCounts: HunterInput["counts"] = {};
    for (const { id } of HUNTER_FIXTURES) {
      const count = integer(counts[id], -1);
      if (count >= 0) hunterCounts[id] = count;
    }

    const electrical = record(state.electrical);
    const feeder = record(electrical.feeder);
    const conductor = CONDUCTOR_TYPES.find((type) => type === feeder.conductor);
    return {
      activeTab: state.activeTab === "electricas" ? "electricas" : defaults.activeTab,
      sanitary: {
        building: {
          kind: enumKey(DAILY_DEMAND_REFS, building.kind) ? building.kind : defaultBuilding.kind,
          lotArea: numeric(building.lotArea, defaultBuilding.lotArea, Number.MIN_VALUE),
          usefulArea: numeric(building.usefulArea, defaultBuilding.usefulArea, Number.MIN_VALUE),
          diningArea: numeric(building.diningArea, defaultBuilding.diningArea, Number.MIN_VALUE),
          units,
        },
        storage: {
          system:
            storageSystem === "solo-cisterna" || storageSystem === "solo-tanque"
              ? storageSystem
              : DEFAULT_STORAGE_OPTIONS.system,
          fireReserveLiters: numeric(
            storage.fireReserveLiters,
            DEFAULT_STORAGE_OPTIONS.fireReserveLiters,
          ),
          cisternUsefulHeight: numeric(
            storage.cisternUsefulHeight,
            DEFAULT_STORAGE_OPTIONS.cisternUsefulHeight,
            Number.MIN_VALUE,
          ),
          tankUsefulHeight: numeric(
            storage.tankUsefulHeight,
            DEFAULT_STORAGE_OPTIONS.tankUsefulHeight,
            Number.MIN_VALUE,
          ),
        },
        hunter: {
          use: hunter.use === "publico" ? "publico" : defaults.sanitary.hunter.use,
          counts: hunterCounts,
          ...(typeof hunter.length === "number" && isFiniteNonNegative(hunter.length)
            ? { length: hunter.length }
            : {}),
        },
      },
      electrical: {
        area: numeric(electrical.area, defaults.electrical.area, Number.MIN_VALUE),
        criterion:
          electrical.criterion === "conservador" ? "conservador" : defaults.electrical.criterion,
        loads: parseLoads(electrical.loads),
        feeder: {
          system: enumKey(SUPPLY_SYSTEMS, feeder.system)
            ? feeder.system
            : DEFAULT_FEEDER_OPTIONS.system,
          powerFactor: numeric(
            feeder.powerFactor,
            DEFAULT_FEEDER_OPTIONS.powerFactor,
            Number.MIN_VALUE,
            1,
          ),
          length: numeric(feeder.length, DEFAULT_FEEDER_OPTIONS.length),
          conductor: conductor ?? DEFAULT_FEEDER_OPTIONS.conductor,
          maxDropPercent: numeric(
            feeder.maxDropPercent,
            DEFAULT_FEEDER_OPTIONS.maxDropPercent,
            Number.MIN_VALUE,
          ),
        },
      },
      savedAt: parseTimestamp(state.savedAt),
    };
  } catch {
    return defaults;
  }
}

export function serializeInstallationsState(state: InstallationsState): string {
  return JSON.stringify(state);
}
