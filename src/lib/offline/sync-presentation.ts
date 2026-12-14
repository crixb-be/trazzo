import { Cloud, CloudOff, CloudAlert, CloudUpload } from "@/components/ui/icons";
import type { SyncResult, SyncStatus } from "./sync";

/** What the user is told after pressing "Sincronizar ahora". Never claims more than happened. */
export function describeSyncResult(result: SyncResult): string {
  const conflictMessage =
    result.conflicts === 1
      ? "Un elemento se editó en otro dispositivo y se restauró en lugar de borrarse."
      : "Algunos elementos se editaron en otro dispositivo y se restauraron en lugar de borrarse.";
  switch (result.status) {
    case "not-configured":
      return "Tus datos están guardados en este dispositivo. El respaldo en la nube aún no está disponible.";
    case "signed-out":
      return "Tus datos están guardados en este dispositivo. Inicia sesión para respaldarlos en tu cuenta.";
    case "account-mismatch":
      return "La cuenta no coincide con el espacio activo. Vuelve a ingresar para sincronizar.";
    case "offline":
      return "Sin conexión: tus cambios quedan guardados aquí y se enviarán al reconectar.";
    case "busy":
      return "Ya hay una sincronización en curso.";
    case "error":
      return result.conflicts > 0
        ? "Se rechazaron borrados por cambios en otro dispositivo. No se pudo completar la sincronización."
        : "No se pudo sincronizar. Tus datos locales están intactos.";
    case "partial":
      return (
        "Se enviaron " +
        result.sent +
        " cambios y " +
        result.failed +
        " quedaron pendientes; se reintentarán. Tus datos locales están intactos." +
        (result.conflicts > 0 ? " " + conflictMessage : "")
      );
    case "ok":
      if (result.conflicts > 0) return conflictMessage;
      return result.sent === 0 && result.pulled === 0
        ? "Todo está al día."
        : "Sincronización completada: " +
            result.sent +
            " cambios enviados y " +
            result.pulled +
            " registros actualizados desde tu cuenta.";
  }
}

export function syncPresentation(status: SyncStatus) {
  if (status.accountMismatch)
    return {
      long: "La cuenta no coincide con el espacio activo",
      short: "Revisa tu sesión",
      icon: CloudAlert,
      backedUp: false,
    };
  if (!status.configured || !status.signedIn)
    return {
      long: "Guardado en este dispositivo",
      short: "Local",
      icon: CloudOff,
      backedUp: false,
    };
  if (status.syncing)
    return {
      long: "Sincronizando…",
      short: "En curso",
      icon: CloudUpload,
      backedUp: false,
    };
  if (status.pending || status.error)
    return {
      long: "Pendiente de sincronizar",
      short: "Pendiente",
      icon: CloudUpload,
      backedUp: false,
    };
  if (status.lastSync)
    return {
      long: "Respaldado en la nube",
      short: "En la nube",
      icon: Cloud,
      backedUp: true,
    };
  return { long: "Guardado en este dispositivo", short: "Local", icon: CloudOff, backedUp: false };
}
