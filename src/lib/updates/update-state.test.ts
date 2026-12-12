import { describe, expect, it } from "vitest";
import { isNewBuild, updateStatusLabel, type UpdateStatus } from "./update-state";

describe("isNewBuild", () => {
  it("detects a different build even if its package version is unchanged", () => {
    expect(isNewBuild("build-a", "build-b")).toBe(true);
    expect(isNewBuild("build-a", "build-a")).toBe(false);
  });

  it.each([
    [undefined, "build-b"],
    ["build-a", null],
    ["", "build-b"],
    ["build-a", ""],
    ["dev", "build-b"],
    ["build-a", "dev"],
  ])("ignores incomplete or development IDs (%s, %s)", (local, remote) => {
    expect(isNewBuild(local, remote)).toBe(false);
  });
});

describe("updateStatusLabel", () => {
  it("shows the last check in 24-hour local time", () => {
    expect(updateStatusLabel("up-to-date", new Date(2026, 11, 11, 14, 5).getTime())).toBe(
      "Tienes la última versión · revisado 14:05",
    );
    expect(updateStatusLabel("up-to-date", null)).toBe("Tienes la última versión");
  });

  it.each<[UpdateStatus, string]>([
    ["idle", "Busca actualizaciones cuando tengas señal."],
    ["checking", "Buscando actualizaciones…"],
    ["available", "Hay una versión nueva lista"],
    ["offline", "Sin conexión: se buscará al volver la señal"],
    ["error", "No se pudo comprobar. Inténtalo de nuevo."],
  ])("labels %s", (status, label) => {
    expect(updateStatusLabel(status, null)).toBe(label);
  });
});
