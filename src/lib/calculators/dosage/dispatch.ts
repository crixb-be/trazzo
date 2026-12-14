import type { Material } from "@/data/seed-rne";
import { DOSAGE_TO_CATALOG } from "./metrado";
import { roundMaterialQuantity, type OrderItem } from "./order";

// Mezcla cyrb128 de cuatro bloques de 32 bits.
function hash128(value: string): string {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;

  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ code, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ code, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ code, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ code, 2716044179);
  }

  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;

  return [h1, h2 ^ h1, h3 ^ h1, h4 ^ h1]
    .map((lane) => (lane >>> 0).toString(16).padStart(8, "0"))
    .join("");
}

export function orderFingerprint(items: readonly OrderItem[]): string {
  const content = items.map(({ kind, label, detail, steelKg, materials }) =>
    JSON.stringify({
      kind,
      label,
      detail,
      steelKg: steelKg ?? null,
      materials: materials.map(({ key, quantity }) => [key, quantity]),
    }),
  );
  return hash128(content.sort().join("\n"));
}

function takeoffUuid(value: string): string {
  const hash = hash128(value);
  const variant = ((parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `8${hash.slice(13, 16)}`,
    `${variant}${hash.slice(17, 20)}`,
    hash.slice(20),
  ].join("-");
}

export function orderTakeoffId(projectId: string, orderId: string, materialCode: string): string {
  return takeoffUuid(JSON.stringify([projectId, orderId, materialCode]));
}

export function legacyOrderTakeoffIds(
  projectId: string,
  items: readonly OrderItem[],
  catalog: readonly Material[],
): string[] {
  const codes = new Set(catalog.map(({ code }) => code));
  // v1.2.0 assigned one ID to each nonzero rounded item/material pair.
  let count = 0;
  for (const { materials } of items) {
    for (const { key, quantity } of materials) {
      const code = DOSAGE_TO_CATALOG[key];
      if (code !== null && codes.has(code) && roundMaterialQuantity(key, quantity) !== 0) count++;
    }
  }
  const fingerprint = orderFingerprint(items);
  return Array.from({ length: count }, (_, index) =>
    takeoffUuid(`${projectId}|${fingerprint}|${index}`),
  );
}
