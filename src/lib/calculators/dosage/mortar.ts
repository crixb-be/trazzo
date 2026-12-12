import type { CalcResult } from "../types";
import {
  INVALID_WASTE,
  MORTAR_MIXES,
  dosageWarnings,
  invalidDosageResult,
  isPositive,
  isValidWaste,
  type MaterialLine,
  type MortarRatio,
} from "./tables";

export interface MortarInput {
  use: "tarrajeo" | "asentado";
  ratio: MortarRatio;
  mode: "area" | "volumen";
  area: number;
  thicknessCm: number;
  volume: number;
  wastePercent: number;
}

export interface MortarValues {
  netVolume: number;
  grossVolume: number;
  materials: MaterialLine[];
}

export function mortarMaterials(
  volume: number,
  ratio: MortarRatio,
  sand: "arena-fina" | "arena-gruesa",
): MaterialLine[] {
  const mix = MORTAR_MIXES[ratio];
  return [
    { key: "cemento", quantity: volume * mix.cement },
    { key: sand, quantity: volume * mix.sand },
    { key: "agua", quantity: volume * mix.water },
  ];
}

export function calculateMortar(input: MortarInput): CalcResult<MortarValues> {
  const empty: MortarValues = { netVolume: 0, grossVolume: 0, materials: [] };
  if (!input || !Object.hasOwn(MORTAR_MIXES, input.ratio)) {
    return invalidDosageResult(empty, "Selecciona una proporción de mortero válida.");
  }
  const { use, ratio, mode, area, thicknessCm, volume, wastePercent } = input;
  if (use !== "tarrajeo" && use !== "asentado") {
    return invalidDosageResult(empty, "Selecciona un uso de mortero válido.");
  }
  if (!isValidWaste(wastePercent)) return invalidDosageResult(empty, INVALID_WASTE);
  if (mode !== "area" && mode !== "volumen") {
    return invalidDosageResult(empty, "Selecciona una forma de ingresar el metrado.");
  }
  if (mode === "volumen" && !isPositive(volume)) {
    return invalidDosageResult(empty, "Ingresa un volumen finito y mayor que cero.");
  }
  if (mode === "area" && (!isPositive(area) || !isPositive(thicknessCm))) {
    return invalidDosageResult(empty, "Ingresa un área y un espesor finitos y mayores que cero.");
  }

  const netVolume = mode === "volumen" ? volume : area * (thicknessCm / 100);
  const grossVolume = netVolume * (1 + wastePercent / 100);
  const materials = mortarMaterials(
    grossVolume,
    ratio,
    use === "tarrajeo" ? "arena-fina" : "arena-gruesa",
  );
  if (!isPositive(grossVolume) || !materials.every(({ quantity }) => Number.isFinite(quantity))) {
    return invalidDosageResult(empty, "El volumen de mortero excede el rango de cálculo.");
  }
  const notes =
    mode === "area" && (thicknessCm < 0.5 || thicknessCm > 4)
      ? ["El espesor está fuera del rango usual de 0.5 a 4 cm."]
      : [];
  return {
    ok: true,
    values: { netVolume, grossVolume, materials },
    checks: [],
    warnings: dosageWarnings(wastePercent, notes),
  };
}
