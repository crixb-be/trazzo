import type { CalcResult } from "../types";
import {
  COMMERCIAL_BAR_LENGTH,
  INVALID_WASTE,
  STEEL_BARS,
  dosageWarnings,
  invalidDosageResult,
  isPositive,
  isValidWaste,
  type MaterialLine,
  type SteelBarId,
} from "./tables";

export interface SteelInput {
  bar: SteelBarId;
  pieceLength: number;
  pieces: number;
  wastePercent: number;
}

export interface SteelValues {
  totalLength: number;
  lengthWithWaste: number;
  barsByLength: number;
  piecesPerBar: number | null;
  barsByCut: number | null;
  bars: number;
  governing: string;
  kgPerM: number;
  weightKg: number;
  netWeightKg: number;
  offcutLength: number;
  materials: MaterialLine[];
}

export function calculateSteel(input: SteelInput): CalcResult<SteelValues> {
  const empty: SteelValues = {
    totalLength: 0,
    lengthWithWaste: 0,
    barsByLength: 0,
    piecesPerBar: null,
    barsByCut: null,
    bars: 0,
    governing: "",
    kgPerM: 0,
    weightKg: 0,
    netWeightKg: 0,
    offcutLength: 0,
    materials: [],
  };
  if (!input || !Object.hasOwn(STEEL_BARS, input.bar)) {
    return invalidDosageResult(empty, "Selecciona un diámetro de acero válido.");
  }
  const { bar, pieceLength, pieces, wastePercent } = input;
  if (!isPositive(pieceLength)) {
    return invalidDosageResult(empty, "Ingresa una longitud de pieza finita y mayor que cero.");
  }
  if (!Number.isSafeInteger(pieces) || pieces < 1) {
    return invalidDosageResult(empty, "Ingresa una cantidad entera de piezas, como mínimo 1.");
  }
  if (!isValidWaste(wastePercent)) return invalidDosageResult(empty, INVALID_WASTE);

  const { kgPerM, materialKey } = STEEL_BARS[bar];
  const totalLength = pieceLength * pieces;
  const lengthWithWaste = totalLength * (1 + wastePercent / 100);
  const barsByLength = Math.ceil(lengthWithWaste / COMMERCIAL_BAR_LENGTH - 1e-9);
  const piecesPerBar =
    pieceLength <= COMMERCIAL_BAR_LENGTH
      ? Math.floor(COMMERCIAL_BAR_LENGTH / pieceLength + 1e-9)
      : null;
  const barsByCut = piecesPerBar === null ? null : Math.ceil(pieces / piecesPerBar);
  const bars = Math.max(barsByLength, barsByCut ?? 0);
  const weightKg = bars * COMMERCIAL_BAR_LENGTH * kgPerM;
  if (piecesPerBar === Infinity || !Number.isSafeInteger(bars) || !Number.isFinite(weightKg)) {
    return invalidDosageResult(empty, "El metrado de acero excede el rango de cálculo.");
  }
  const governing =
    piecesPerBar !== null && barsByCut !== null && barsByCut >= barsByLength
      ? `Gobierna el despiece: ${piecesPerBar.toLocaleString("es-PE")} ${piecesPerBar === 1 ? "pieza" : "piezas"} por varilla`
      : "Gobierna la longitud con desperdicio";
  const notes =
    piecesPerBar === null
      ? ["Piezas mayores de 9 m requieren empalmes por traslape, no incluidos en el metrado."]
      : [];
  return {
    ok: true,
    values: {
      totalLength,
      lengthWithWaste,
      barsByLength,
      piecesPerBar,
      barsByCut,
      bars,
      governing,
      kgPerM,
      weightKg,
      netWeightKg: totalLength * kgPerM,
      offcutLength: bars * COMMERCIAL_BAR_LENGTH - totalLength,
      materials: [{ key: materialKey, quantity: bars }],
    },
    checks: [],
    warnings: dosageWarnings(wastePercent, notes),
  };
}
