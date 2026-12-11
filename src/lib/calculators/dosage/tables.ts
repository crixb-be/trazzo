import type { CalcResult } from "../types";

export const DOSAGE_REFERENCE_NOTE =
  "Dosificaciones y rendimientos referenciales (tablas usuales en Perú, CAPECO). Ajusta con el diseño de mezcla, la humedad de los agregados y los insumos reales de obra.";

export const COMMERCIAL_BAR_LENGTH = 9;

export const STEEL_BARS = {
  "1/4": { diameter: '1/4"', mm: 6.35, kgPerM: 0.25, materialKey: "acero-1-4" },
  "3/8": { diameter: '3/8"', mm: 9.53, kgPerM: 0.56, materialKey: "acero-3-8" },
  "1/2": { diameter: '1/2"', mm: 12.7, kgPerM: 0.99, materialKey: "acero-1-2" },
  "5/8": { diameter: '5/8"', mm: 15.88, kgPerM: 1.55, materialKey: "acero-5-8" },
  "3/4": { diameter: '3/4"', mm: 19.05, kgPerM: 2.24, materialKey: "acero-3-4" },
  "1": { diameter: '1"', mm: 25.4, kgPerM: 3.97, materialKey: "acero-1" },
} as const;
export type SteelBarId = keyof typeof STEEL_BARS;
export const STEEL_BAR_IDS = ["1/4", "3/8", "1/2", "5/8", "3/4", "1"] as const;

function steelMaterial(bar: SteelBarId) {
  return {
    label: "Acero corrugado " + STEEL_BARS[bar].diameter,
    unit: "varillas de 9 m",
    decimals: "ceil",
  } as const;
}

// El orden de las claves es el orden de presentación del pedido.
export const MATERIALS = {
  cemento: { label: "Cemento Portland tipo I (bolsa 42.5 kg)", unit: "bolsas", decimals: "ceil" },
  "arena-gruesa": { label: "Arena gruesa", unit: "m³", decimals: 2 },
  "arena-fina": { label: "Arena fina", unit: "m³", decimals: 2 },
  piedra: { label: 'Piedra chancada 1/2"', unit: "m³", decimals: 2 },
  "ladrillo-kk18": { label: "Ladrillo King Kong 18 huecos", unit: "und", decimals: "ceil" },
  "ladrillo-pandereta": { label: "Ladrillo pandereta", unit: "und", decimals: "ceil" },
  "ladrillo-caravista": { label: "Ladrillo caravista", unit: "und", decimals: "ceil" },
  "acero-1-4": steelMaterial("1/4"),
  "acero-3-8": steelMaterial("3/8"),
  "acero-1-2": steelMaterial("1/2"),
  "acero-5-8": steelMaterial("5/8"),
  "acero-3-4": steelMaterial("3/4"),
  "acero-1": steelMaterial("1"),
  agua: { label: "Agua (referencial)", unit: "L", decimals: 0 },
} as const;
export type MaterialKey = keyof typeof MATERIALS;
export interface MaterialLine {
  key: MaterialKey;
  quantity: number;
}

// Por m³ de concreto con piedra de 1/2" y asentamiento de 3–4".
export const CONCRETE_MIXES = {
  140: { proportion: "1 : 2.5 : 3.5", cement: 7.01, sand: 0.51, stone: 0.64, water: 184 },
  175: { proportion: "1 : 2.5 : 2.5", cement: 8.43, sand: 0.54, stone: 0.55, water: 185 },
  210: { proportion: "1 : 2 : 2", cement: 9.73, sand: 0.52, stone: 0.53, water: 186 },
  245: { proportion: "1 : 1.5 : 1.5", cement: 11.5, sand: 0.5, stone: 0.51, water: 187 },
  280: { proportion: "1 : 1 : 1.5", cement: 13.34, sand: 0.45, stone: 0.51, water: 189 },
} as const;
export type ConcreteStrength = keyof typeof CONCRETE_MIXES;
export const CONCRETE_STRENGTHS = [140, 175, 210, 245, 280] as const;

export const MORTAR_MIXES = {
  "1:4": { cement: 8.9, sand: 1, water: 250 },
  "1:5": { cement: 7.4, sand: 1.05, water: 240 },
} as const;
export type MortarRatio = keyof typeof MORTAR_MIXES;

export const BRICKS = {
  kk18: {
    label: "King Kong 18 huecos",
    length: 24,
    width: 13,
    height: 9,
    materialKey: "ladrillo-kk18",
  },
  pandereta: {
    label: "Pandereta",
    length: 23,
    width: 12,
    height: 9,
    materialKey: "ladrillo-pandereta",
  },
  caravista: {
    label: "Caravista",
    length: 24,
    width: 12,
    height: 9,
    materialKey: "ladrillo-caravista",
  },
} as const;
export type BrickId = keyof typeof BRICKS;

export const BONDS = {
  soga: { label: "Soga", faceWidth: "length", faceHeight: "height", thickness: "width" },
  cabeza: { label: "Cabeza", faceWidth: "width", faceHeight: "height", thickness: "length" },
  canto: { label: "Canto", faceWidth: "length", faceHeight: "width", thickness: "height" },
} as const;
export type BondId = keyof typeof BONDS;

export function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

export function isValidWaste(percent: number): boolean {
  return Number.isFinite(percent) && percent >= 0 && percent <= 50;
}

export const INVALID_WASTE = "El desperdicio debe estar entre 0 y 50 %.";

export function invalidDosageResult<T>(values: T, message: string): CalcResult<T> {
  return { ok: false, values, checks: [], warnings: [message, DOSAGE_REFERENCE_NOTE] };
}

export function dosageWarnings(wastePercent: number, notes: string[] = []): string[] {
  return [
    ...(wastePercent > 25
      ? ["El desperdicio supera el 25 %. Revisa el porcentaje ingresado."]
      : []),
    ...notes,
    DOSAGE_REFERENCE_NOTE,
  ];
}
