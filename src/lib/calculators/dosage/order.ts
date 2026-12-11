import { MATERIALS, type MaterialKey, type MaterialLine } from "./tables";

export const DOSAGE_KINDS = {
  concreto: "Concreto",
  mortero: "Mortero",
  albanileria: "Albañilería",
  acero: "Acero",
} as const;

export const ORDER_ITEM_LIMIT = 100;

/** El agua de amasado se muestra en cada cálculo, pero no se compra en ferretería. */
export const ORDER_EXCLUDED_MATERIALS: ReadonlySet<MaterialKey> = new Set<MaterialKey>(["agua"]);

export const ORDER_ROUNDING_NOTE = "Totales redondeados sobre la suma exacta de partidas.";
export const ORDER_TEXT_LIMIT = 80;

export interface OrderItem {
  id: string;
  kind: keyof typeof DOSAGE_KINDS;
  label: string;
  detail: string;
  materials: MaterialLine[];
  steelKg?: number;
  createdAt: string;
}

export interface ConsolidatedLine extends MaterialLine {
  label: string;
  unit: string;
  kg?: number;
}

export function createOrderItem(
  kind: OrderItem["kind"],
  label: string,
  detail: string,
  materials: MaterialLine[],
  steelKg?: number,
  id = globalThis.crypto?.randomUUID?.() ??
    `partida-${Date.now()}-${Math.random().toString(36).slice(2)}`,
): OrderItem {
  return {
    id,
    kind,
    label: label.trim().slice(0, ORDER_TEXT_LIMIT).trimEnd() || DOSAGE_KINDS[kind],
    detail: detail.trim().replace(/[\r\n]+/g, " "),
    materials: materials.map((line) => ({ ...line })),
    ...(steelKg === undefined ? {} : { steelKg }),
    createdAt: new Date().toISOString(),
  };
}

const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];

export function roundMaterialQuantity(key: MaterialKey, quantity: number): number {
  const { decimals } = MATERIALS[key];
  if (decimals === "ceil") return Math.ceil(quantity);
  if (decimals === 0) return Math.round(quantity);
  if (quantity === 0) return 0;

  const factor = 10 ** decimals;
  const scaled = quantity * factor;
  if (!Number.isFinite(scaled)) return quantity;
  // Un producto o una suma puede exceder por unos ulps un entero exacto.
  const nearest = Math.round(scaled);
  const guarded =
    nearest > 0 && Math.abs(scaled - nearest) <= Math.min(1e-9, 4 * Number.EPSILON * scaled)
      ? nearest
      : Math.ceil(scaled);
  return guarded / factor;
}

export function consolidateOrder(items: readonly OrderItem[]): ConsolidatedLine[] {
  const quantities = new Map<MaterialKey, number>();
  const steelWeights = new Map<MaterialKey, number>();
  for (const item of items) {
    for (const { key, quantity } of item.materials) {
      quantities.set(key, (quantities.get(key) ?? 0) + quantity);
    }
    // Cada partida de acero corresponde a un único diámetro.
    const steel = item.materials.find(
      ({ key, quantity }) => key.startsWith("acero-") && quantity > 0,
    );
    if (item.kind === "acero" && steel && item.steelKg !== undefined) {
      steelWeights.set(steel.key, (steelWeights.get(steel.key) ?? 0) + item.steelKg);
    }
  }
  return MATERIAL_KEYS.flatMap((key) => {
    if (ORDER_EXCLUDED_MATERIALS.has(key)) return [];
    const quantity = roundMaterialQuantity(key, quantities.get(key) ?? 0);
    if (quantity <= 0) return [];
    const { label, unit } = MATERIALS[key];
    const weight = steelWeights.get(key);
    return [
      {
        key,
        label,
        unit,
        quantity,
        ...(weight === undefined ? {} : { kg: Math.round(weight * 10) / 10 }),
      },
    ];
  });
}
