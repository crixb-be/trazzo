import type { CalcResult } from "../types";
import {
  CONCRETE_MIXES,
  CONCRETE_STRENGTHS,
  INVALID_WASTE,
  dosageWarnings,
  invalidDosageResult,
  isPositive,
  isValidWaste,
  type ConcreteStrength,
  type MaterialLine,
} from "./tables";

export interface ConcreteInput {
  fc: ConcreteStrength;
  mode: "volumen" | "dimensiones";
  volume: number;
  length: number;
  width: number;
  height: number;
  elements: number;
  wastePercent: number;
}

export interface ConcreteValues {
  netVolume: number;
  grossVolume: number;
  mix: (typeof CONCRETE_MIXES)[ConcreteStrength] | null;
  materials: MaterialLine[];
}

export function calculateConcrete(input: ConcreteInput): CalcResult<ConcreteValues> {
  const empty: ConcreteValues = { netVolume: 0, grossVolume: 0, mix: null, materials: [] };
  if (!input || !CONCRETE_STRENGTHS.includes(input.fc)) {
    return invalidDosageResult(empty, "Selecciona una resistencia de concreto válida.");
  }
  const { fc, mode, volume, length, width, height, elements, wastePercent } = input;
  if (!isValidWaste(wastePercent)) return invalidDosageResult(empty, INVALID_WASTE);
  if (mode !== "volumen" && mode !== "dimensiones") {
    return invalidDosageResult(empty, "Selecciona una forma de ingresar el volumen.");
  }
  if (mode === "volumen" && !isPositive(volume)) {
    return invalidDosageResult(empty, "Ingresa un volumen finito y mayor que cero.");
  }
  if (mode === "dimensiones") {
    if (![length, width, height].every(isPositive)) {
      return invalidDosageResult(empty, "Ingresa dimensiones finitas y mayores que cero.");
    }
    if (!Number.isSafeInteger(elements) || elements < 1) {
      return invalidDosageResult(empty, "Ingresa una cantidad entera de elementos, como mínimo 1.");
    }
  }

  const mix = CONCRETE_MIXES[fc];
  const netVolume = mode === "volumen" ? volume : length * width * height * elements;
  const grossVolume = netVolume * (1 + wastePercent / 100);
  const materials: MaterialLine[] = [
    { key: "cemento", quantity: grossVolume * mix.cement },
    { key: "arena-gruesa", quantity: grossVolume * mix.sand },
    { key: "piedra", quantity: grossVolume * mix.stone },
    { key: "agua", quantity: grossVolume * mix.water },
  ];
  if (!isPositive(grossVolume) || !materials.every(({ quantity }) => Number.isFinite(quantity))) {
    return invalidDosageResult(empty, "El volumen de concreto excede el rango de cálculo.");
  }
  return {
    ok: true,
    values: { netVolume, grossVolume, mix, materials },
    checks: [],
    warnings: dosageWarnings(wastePercent),
  };
}
