import { isFiniteNonNegative } from "../types";
import type { ConcreteInput } from "./concrete";
import type { MasonryInput } from "./masonry";
import type { MortarInput } from "./mortar";
import { DOSAGE_KINDS, ORDER_ITEM_LIMIT, ORDER_TEXT_LIMIT, type OrderItem } from "./order";
import type { SteelInput } from "./steel";
import {
  BONDS,
  BRICKS,
  CONCRETE_STRENGTHS,
  MATERIALS,
  MORTAR_MIXES,
  STEEL_BARS,
  type MaterialLine,
} from "./tables";

export const LEGACY_DOSAGE_STORAGE_KEY = "trazzo-dosificacion-v1";

export interface DosageState {
  activeTab: OrderItem["kind"];
  concrete: ConcreteInput & { label: string };
  mortar: MortarInput & { label: string };
  masonry: MasonryInput & { label: string };
  steel: SteelInput & { label: string };
  order: { id: string; reference: string; items: OrderItem[] };
  savedAt: string | null;
}

export const DEFAULT_DOSAGE_STATE: DosageState = {
  activeTab: "concreto",
  concrete: {
    fc: 210,
    mode: "dimensiones",
    volume: 0.6,
    length: 1,
    width: 1,
    height: 0.6,
    elements: 1,
    wastePercent: 5,
    label: "",
  },
  mortar: {
    use: "tarrajeo",
    ratio: "1:5",
    mode: "area",
    area: 10,
    thicknessCm: 1.5,
    volume: 0.15,
    wastePercent: 10,
    label: "",
  },
  masonry: {
    brick: "kk18",
    bond: "soga",
    area: 10,
    jointCm: 1.5,
    mortarRatio: "1:4",
    wastePercent: 7,
    label: "",
  },
  steel: { bar: "3/8", pieceLength: 3, pieces: 10, wastePercent: 5, label: "" },
  order: { id: "", reference: "", items: [] },
  savedAt: null,
};

function record(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

function numeric(
  input: unknown,
  fallback: number,
  minimum = Number.MIN_VALUE,
  maximum = Infinity,
): number {
  return typeof input === "number" &&
    isFiniteNonNegative(input) &&
    input >= minimum &&
    input <= maximum
    ? input
    : fallback;
}

function integer(input: unknown, fallback: number): number {
  return typeof input === "number" && Number.isSafeInteger(input) && input >= 1 ? input : fallback;
}

function enumKey<T extends Record<string, unknown>>(values: T, input: unknown): input is keyof T {
  return typeof input === "string" && Object.hasOwn(values, input);
}

function shortText(input: unknown): string {
  return typeof input === "string" ? input.trim().slice(0, ORDER_TEXT_LIMIT).trimEnd() : "";
}

function parseTimestamp(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const time = Date.parse(input);
  const canonical = input.replace(/T(\d{2}:\d{2}:\d{2})Z$/, "T$1.000Z");
  return Number.isFinite(time) && new Date(time).toISOString() === canonical ? input : null;
}

function parseMaterials(input: unknown): MaterialLine[] {
  if (!Array.isArray(input)) return [];
  const materials: MaterialLine[] = [];
  for (const value of input) {
    const { key, quantity } = record(value);
    if (enumKey(MATERIALS, key) && typeof quantity === "number" && isFiniteNonNegative(quantity)) {
      materials.push({ key, quantity });
    }
  }
  return materials;
}

function parseItems(input: unknown): OrderItem[] {
  if (!Array.isArray(input)) return [];
  const ids = new Set<string>();
  const items: OrderItem[] = [];
  for (const value of input) {
    const item = record(value);
    const { kind, steelKg } = item;
    const createdAt = parseTimestamp(item.createdAt);
    const label = shortText(item.label);
    const detail =
      typeof item.detail === "string" ? item.detail.trim().replace(/[\r\n]+/g, " ") : "";
    if (
      !enumKey(DOSAGE_KINDS, kind) ||
      !createdAt ||
      !label ||
      !detail ||
      typeof item.id !== "string" ||
      !item.id.trim()
    ) {
      continue;
    }
    const materials = parseMaterials(item.materials);
    if (!materials.some(({ quantity }) => quantity > 0)) continue;
    let id = item.id.trim();
    while (ids.has(id)) id += "-";
    ids.add(id);
    items.push({
      id,
      kind,
      label,
      detail,
      materials,
      createdAt,
      ...(kind === "acero" && typeof steelKg === "number" && isFiniteNonNegative(steelKg)
        ? { steelKg }
        : {}),
    });
    if (items.length === ORDER_ITEM_LIMIT) break;
  }
  return items;
}

export function createDosageOrderId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `pedido-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function parseDosageState(raw: string | null): DosageState {
  const defaults = DEFAULT_DOSAGE_STATE;
  try {
    const state = record(JSON.parse(raw ?? "{}"));
    const concrete = record(state.concrete);
    const mortar = record(state.mortar);
    const masonry = record(state.masonry);
    const steel = record(state.steel);
    const order = record(state.order);
    const orderId = typeof order.id === "string" ? order.id.trim() : "";
    return {
      activeTab: enumKey(DOSAGE_KINDS, state.activeTab) ? state.activeTab : defaults.activeTab,
      concrete: {
        fc: CONCRETE_STRENGTHS.find((fc) => fc === concrete.fc) ?? defaults.concrete.fc,
        mode: concrete.mode === "volumen" ? "volumen" : defaults.concrete.mode,
        volume: numeric(concrete.volume, defaults.concrete.volume),
        length: numeric(concrete.length, defaults.concrete.length),
        width: numeric(concrete.width, defaults.concrete.width),
        height: numeric(concrete.height, defaults.concrete.height),
        elements: integer(concrete.elements, defaults.concrete.elements),
        wastePercent: numeric(concrete.wastePercent, defaults.concrete.wastePercent, 0, 50),
        label: shortText(concrete.label),
      },
      mortar: {
        use: mortar.use === "asentado" ? "asentado" : defaults.mortar.use,
        ratio: enumKey(MORTAR_MIXES, mortar.ratio) ? mortar.ratio : defaults.mortar.ratio,
        mode: mortar.mode === "volumen" ? "volumen" : defaults.mortar.mode,
        area: numeric(mortar.area, defaults.mortar.area),
        thicknessCm: numeric(mortar.thicknessCm, defaults.mortar.thicknessCm),
        volume: numeric(mortar.volume, defaults.mortar.volume),
        wastePercent: numeric(mortar.wastePercent, defaults.mortar.wastePercent, 0, 50),
        label: shortText(mortar.label),
      },
      masonry: {
        brick: enumKey(BRICKS, masonry.brick) ? masonry.brick : defaults.masonry.brick,
        bond: enumKey(BONDS, masonry.bond) ? masonry.bond : defaults.masonry.bond,
        area: numeric(masonry.area, defaults.masonry.area),
        jointCm: numeric(masonry.jointCm, defaults.masonry.jointCm, 1, 1.5),
        mortarRatio: enumKey(MORTAR_MIXES, masonry.mortarRatio)
          ? masonry.mortarRatio
          : defaults.masonry.mortarRatio,
        wastePercent: numeric(masonry.wastePercent, defaults.masonry.wastePercent, 0, 50),
        label: shortText(masonry.label),
      },
      steel: {
        bar: enumKey(STEEL_BARS, steel.bar) ? steel.bar : defaults.steel.bar,
        pieceLength: numeric(steel.pieceLength, defaults.steel.pieceLength),
        pieces: integer(steel.pieces, defaults.steel.pieces),
        wastePercent: numeric(steel.wastePercent, defaults.steel.wastePercent, 0, 50),
        label: shortText(steel.label),
      },
      order: {
        id: orderId.length <= ORDER_TEXT_LIMIT ? orderId : "",
        reference: shortText(order.reference),
        items: parseItems(order.items),
      },
      savedAt: parseTimestamp(state.savedAt),
    };
  } catch {
    return defaults;
  }
}

export function serializeDosageState(state: DosageState): string {
  return JSON.stringify(state);
}
