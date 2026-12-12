export type UpdateStatus = "idle" | "checking" | "up-to-date" | "available" | "offline" | "error";

export function isNewBuild(
  localBuildId: string | null | undefined,
  remoteBuildId: string | null | undefined,
): boolean {
  return Boolean(
    localBuildId &&
    remoteBuildId &&
    localBuildId !== "dev" &&
    remoteBuildId !== "dev" &&
    localBuildId !== remoteBuildId,
  );
}

const checkedTimeFormat = new Intl.DateTimeFormat("es-PE", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function updateStatusLabel(status: UpdateStatus, lastCheckedAt: number | null): string {
  switch (status) {
    case "checking":
      return "Buscando actualizaciones…";
    case "up-to-date":
      return lastCheckedAt === null
        ? "Tienes la última versión"
        : "Tienes la última versión · revisado " + checkedTimeFormat.format(lastCheckedAt);
    case "available":
      return "Hay una versión nueva lista";
    case "offline":
      return "Sin conexión: se buscará al volver la señal";
    case "error":
      return "No se pudo comprobar. Inténtalo de nuevo.";
    case "idle":
      return "Busca actualizaciones cuando tengas señal.";
  }
}
