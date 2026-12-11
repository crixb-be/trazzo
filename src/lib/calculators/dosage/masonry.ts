import type { CalcResult } from "../types";
import { mortarMaterials } from "./mortar";
import {
  BONDS,
  BRICKS,
  INVALID_WASTE,
  MORTAR_MIXES,
  dosageWarnings,
  invalidDosageResult,
  isPositive,
  isValidWaste,
  type BondId,
  type BrickId,
  type MaterialLine,
  type MortarRatio,
} from "./tables";

export interface MasonryInput {
  brick: BrickId;
  bond: BondId;
  area: number;
  jointCm: number;
  mortarRatio: MortarRatio;
  wastePercent: number;
}

export interface MasonryValues {
  bricksPerM2: number;
  mortarPerM2: number;
  wallThicknessCm: number;
  bricks: number;
  mortarVolume: number;
  materials: MaterialLine[];
}

export function calculateMasonry(input: MasonryInput): CalcResult<MasonryValues> {
  const empty: MasonryValues = {
    bricksPerM2: 0,
    mortarPerM2: 0,
    wallThicknessCm: 0,
    bricks: 0,
    mortarVolume: 0,
    materials: [],
  };
  if (!input || !Object.hasOwn(BRICKS, input.brick) || !Object.hasOwn(BONDS, input.bond)) {
    return invalidDosageResult(empty, "Selecciona un ladrillo y un aparejo válidos.");
  }
  const { brick, bond, area, jointCm, mortarRatio, wastePercent } = input;
  if (!Object.hasOwn(MORTAR_MIXES, mortarRatio)) {
    return invalidDosageResult(empty, "Selecciona una proporción de mortero válida.");
  }
  if (!isPositive(area))
    return invalidDosageResult(empty, "Ingresa un área finita y mayor que cero.");
  if (!Number.isFinite(jointCm) || jointCm < 1 || jointCm > 1.5) {
    return invalidDosageResult(empty, "La junta debe estar entre 1.0 y 1.5 cm");
  }
  if (!isValidWaste(wastePercent)) return invalidDosageResult(empty, INVALID_WASTE);

  const dimensions = BRICKS[brick];
  const { faceWidth, faceHeight, thickness } = BONDS[bond];
  const wallThicknessCm = dimensions[thickness];
  const moduleWidth = (dimensions[faceWidth] + jointCm) / 100;
  const moduleHeight = (dimensions[faceHeight] + jointCm) / 100;
  const bricksPerM2 = 1 / (moduleWidth * moduleHeight);
  const brickVolume = (dimensions.length * dimensions.width * dimensions.height) / 100 ** 3;
  const mortarPerM2 = Math.max(0, wallThicknessCm / 100 - bricksPerM2 * brickVolume);
  const factor = 1 + wastePercent / 100;
  const bricks = area * bricksPerM2 * factor;
  const mortarVolume = area * mortarPerM2 * factor;
  const materials: MaterialLine[] = [
    { key: dimensions.materialKey, quantity: bricks },
    ...mortarMaterials(mortarVolume, mortarRatio, "arena-gruesa"),
  ];
  if (!materials.every(({ quantity }) => Number.isFinite(quantity))) {
    return invalidDosageResult(empty, "El área de muro excede el rango de cálculo.");
  }
  return {
    ok: true,
    values: { bricksPerM2, mortarPerM2, wallThicknessCm, bricks, mortarVolume, materials },
    checks: [],
    warnings: dosageWarnings(wastePercent, [
      "Los ladrillos huecos absorben mortero adicional en sus huecos. El metrado excluye ese consumo.",
    ]),
  };
}
