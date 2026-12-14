import { MATERIALS, type Material } from "@/data/seed-rne";
import type { Takeoff } from "@/lib/offline/db";
import { isFiniteNonNegative } from "../types";
import { consolidateOrder, type OrderItem } from "./order";
import type { MaterialKey } from "./tables";

export const DOSAGE_TO_CATALOG: Record<MaterialKey, string | null> = {
  cemento: "cemento-portland-tipo-i",
  "arena-gruesa": "arena-gruesa",
  "arena-fina": "arena-fina",
  piedra: "piedra-chancada-1-2",
  "ladrillo-kk18": "ladrillo-king-kong-18",
  "ladrillo-pandereta": "ladrillo-pandereta",
  "ladrillo-caravista": "ladrillo-caravista",
  "acero-1-4": "acero-1-4",
  "acero-3-8": "acero-3-8",
  "acero-1-2": "acero-1-2",
  "acero-5-8": "acero-5-8",
  "acero-3-4": "acero-3-4",
  "acero-1": "acero-1",
  agua: null,
};

export interface DosageOrder {
  id: string;
  reference: string;
  items: readonly OrderItem[];
}

export function resolveOrderCatalog(
  live: readonly Material[],
  seed: readonly Material[] = MATERIALS,
): Material[] {
  const materials = new Map(seed.map((material) => [material.code, material]));
  for (const material of live) {
    if (isFiniteNonNegative(material.ref_price_pen)) materials.set(material.code, material);
  }
  return Object.values(DOSAGE_TO_CATALOG).flatMap((code) => {
    const material = code === null ? undefined : materials.get(code);
    return material ? [material] : [];
  });
}

export function orderTakeoffSubtotal(total: number, unitPricePen: number): number {
  const subtotalPen = Math.round(total * unitPricePen * 100) / 100;
  if (!Number.isFinite(subtotalPen)) throw new Error("El costo está fuera de rango.");
  return subtotalPen;
}

export function orderTakeoffs(
  { id, reference, items }: DosageOrder,
  catalog: readonly Material[],
): (Omit<Takeoff, "id" | "projectId" | "updatedAt" | "syncState"> & { unitPricePen: number })[] {
  const materials = new Map(catalog.map((material) => [material.code, material]));
  const name = reference.trim() || "Pedido de obra";
  return consolidateOrder(items).flatMap(({ key, quantity }) => {
    const code = DOSAGE_TO_CATALOG[key];
    if (code === null) return [];
    const material = materials.get(code);
    if (!material) throw new Error(`Material no disponible en el catálogo: ${code}.`);
    return [
      {
        partName: `${name} · ${material.name}`,
        materialCode: code,
        length: 0,
        width: 0,
        height: 0,
        quantity,
        total: quantity,
        wastePct: 0,
        unitPricePen: material.ref_price_pen,
        subtotalPen: orderTakeoffSubtotal(quantity, material.ref_price_pen),
        source: "dosificacion",
        sourceRef: id,
      },
    ];
  });
}
