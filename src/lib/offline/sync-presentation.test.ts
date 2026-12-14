import { Cloud, CloudAlert, CloudOff, CloudUpload } from "@/components/ui/icons";
import { describe, expect, it } from "vitest";
import { describeSyncResult, syncPresentation } from "./sync-presentation";
import type { SyncStatus } from "./sync";

const local: SyncStatus = {
  configured: false,
  signedIn: false,
  online: true,
  syncing: false,
  accountMismatch: false,
  pending: 3,
  lastSync: null,
  error: null,
};

it("keeps local work local even when it has queued writes", () => {
  expect(syncPresentation(local)).toEqual({
    long: "Guardado en este dispositivo",
    short: "Local",
    icon: CloudOff,
    backedUp: false,
  });
  expect(syncPresentation({ ...local, configured: true, error: "Reintentar" }).short).toBe("Local");
});

it("gives account mismatch priority and keeps text and icon in agreement", () => {
  expect(syncPresentation({ ...local, syncing: true, accountMismatch: true })).toMatchObject({
    short: "Revisa tu sesión",
    icon: CloudAlert,
    backedUp: false,
  });
  const account = { ...local, configured: true, signedIn: true, lastSync: "ahora" };
  expect(syncPresentation(account)).toMatchObject({ short: "Pendiente", icon: CloudUpload });
  expect(syncPresentation({ ...account, pending: 0 })).toMatchObject({
    short: "En la nube",
    icon: Cloud,
    backedUp: true,
  });
});

describe("describeSyncResult", () => {
  const base = { sent: 0, failed: 0, pulled: 0, conflicts: 0, error: null };

  it("never reports success when nothing reached the cloud", () => {
    expect(describeSyncResult({ ...base, status: "signed-out" })).toMatch(/Inicia sesión/);
    expect(describeSyncResult({ ...base, status: "not-configured" })).toMatch(/este dispositivo/);
    expect(describeSyncResult({ ...base, status: "offline" })).toMatch(/Sin conexión/);
  });

  it("reports partial failures and real totals", () => {
    expect(describeSyncResult({ ...base, status: "partial", sent: 2, failed: 1 })).toMatch(
      /2 cambios y 1 quedaron pendientes/,
    );
    expect(describeSyncResult({ ...base, status: "ok", sent: 3, pulled: 5 })).toMatch(
      /3 cambios enviados y 5 registros/,
    );
    expect(describeSyncResult({ ...base, status: "ok" })).toBe("Todo está al día.");
  });

  it("reports rejected deletes that were restored from another device", () => {
    expect(describeSyncResult({ ...base, status: "ok", conflicts: 1 })).toBe(
      "Un elemento se editó en otro dispositivo y se restauró en lugar de borrarse.",
    );
    expect(describeSyncResult({ ...base, status: "partial", failed: 1, conflicts: 2 })).toMatch(
      /se editaron en otro dispositivo y se restauraron/,
    );
  });
});
