import type { Material } from "@/data/seed-rne";
import type { Takeoff } from "@/lib/offline/db";
import { roundMaterialQuantity, type OrderItem } from "./order";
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

export function orderItemTakeoffs(
  items: readonly OrderItem[],
  catalog: readonly Material[],
): Omit<Takeoff, "id" | "projectId" | "updatedAt" | "syncState">[] {
  const materials = new Map(catalog.map((material) => [material.code, material]));
  return items.flatMap((item) =>
    item.materials.flatMap(({ key, quantity }) => {
      const code = DOSAGE_TO_CATALOG[key];
      if (code === null || quantity === 0) return [];
      const material = materials.get(code);
      if (!material) throw new Error(`Material no disponible en el catálogo: ${code}.`);
      const total = roundMaterialQuantity(key, quantity);
      if (total === 0) return [];
      const subtotalPen = Math.round(total * material.ref_price_pen * 100) / 100;
      if (!Number.isFinite(subtotalPen)) throw new Error("El costo está fuera de rango.");

      return [
        {
          partName: `${item.label} · ${material.name}`,
          materialCode: code,
          length: 0,
          width: 0,
          height: 0,
          quantity: total,
          total,
          wastePct: 0,
          unitPricePen: material.ref_price_pen,
          subtotalPen,
        },
      ];
    }),
  );
}
