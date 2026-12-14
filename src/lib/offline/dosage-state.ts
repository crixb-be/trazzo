import {
  createDosageOrderId,
  LEGACY_DOSAGE_STORAGE_KEY,
  parseDosageState,
  serializeDosageState,
  type DosageState,
} from "@/lib/calculators/dosage/storage";
import type { TrazzoDB } from "./db";
import { getActiveDatabase, getActiveWorkspaceId, GUEST_WORKSPACE } from "./workspace";

export const DOSAGE_META_KEY = "dosage:state";

export async function saveDosageState(local: TrazzoDB, state: DosageState): Promise<void> {
  await local.meta.put({ key: DOSAGE_META_KEY, value: serializeDosageState(state) });
}

export async function loadDosageState(local: TrazzoDB): Promise<DosageState> {
  const isGuest = () => getActiveWorkspaceId() === GUEST_WORKSPACE && local === getActiveDatabase();
  let migrated: string | null = null;
  const state = await local.transaction("rw", local.meta, async () => {
    const saved = await local.meta.get(DOSAGE_META_KEY);
    let raw = saved?.value ?? null;
    if (!saved && isGuest()) {
      try {
        raw = migrated = window.localStorage.getItem(LEGACY_DOSAGE_STORAGE_KEY);
      } catch {
        // Browser storage may be blocked.
      }
    }

    const state = parseDosageState(raw);
    const needsId = state.order.items.length > 0 && !state.order.id;
    if (needsId) state.order.id = createDosageOrderId();
    if (needsId || migrated !== null) await saveDosageState(local, state);
    return state;
  });

  if (migrated !== null) {
    try {
      if (window.localStorage.getItem(LEGACY_DOSAGE_STORAGE_KEY) === migrated) {
        window.localStorage.removeItem(LEGACY_DOSAGE_STORAGE_KEY);
      }
    } catch {
      // The IndexedDB copy remains available.
    }
  }
  return state;
}
