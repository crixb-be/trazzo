import type { CalcResult } from "../types";
import type { ConcreteInput, ConcreteValues } from "./concrete";
import type { MasonryInput, MasonryValues } from "./masonry";
import type { MortarInput, MortarValues } from "./mortar";
import {
  ORDER_ROUNDING_NOTE,
  consolidateOrder,
  roundMaterialQuantity,
  type OrderItem,
} from "./order";
import type { SteelInput, SteelValues } from "./steel";
import {
  BONDS,
  BRICKS,
  DOSAGE_REFERENCE_NOTE,
  MATERIALS,
  STEEL_BARS,
  type MaterialLine,
} from "./tables";

export function formatDosageNumber(value: number, maximumFractionDigits = 3): string {
  return value.toLocaleString("es-PE", { maximumFractionDigits });
}

const format = formatDosageNumber;

export function formatMaterialQuantity({ key, quantity }: MaterialLine): string {
  const { decimals } = MATERIALS[key];
  return format(roundMaterialQuantity(key, quantity), decimals === "ceil" ? 0 : decimals);
}

function finishSummary(
  title: string,
  result: CalcResult<{ materials: MaterialLine[] }>,
  lines: string[],
): string {
  const warnings = [...new Set(result.warnings)].filter(
    (warning) => warning !== DOSAGE_REFERENCE_NOTE,
  );
  const materials = result.values.materials.map((line) => {
    const { label, unit } = MATERIALS[line.key];
    return `• ${label}: ${formatMaterialQuantity(line)} ${unit}`;
  });
  return [
    `*TRAZZO · ${title}*`,
    ...(result.ok ? [...lines.map((line) => `• ${line}`), "", "*Materiales*", ...materials] : []),
    ...(warnings.length ? ["", ...warnings.map((warning) => `• ${warning}`)] : []),
    "",
    DOSAGE_REFERENCE_NOTE,
  ].join("\n");
}

export function concreteSummary(input: ConcreteInput, result: CalcResult<ConcreteValues>): string {
  const { netVolume, grossVolume, mix } = result.values;
  return finishSummary(`Concreto f'c ${input.fc}`, result, [
    `Resistencia: ${input.fc} kg/cm² · Proporción: ${mix?.proportion}`,
    `Volumen neto: ${format(netVolume)} m³`,
    `Volumen con desperdicio (${format(input.wastePercent)} %): ${format(grossVolume)} m³`,
  ]);
}

export function mortarSummary(input: MortarInput, result: CalcResult<MortarValues>): string {
  const { netVolume, grossVolume } = result.values;
  return finishSummary(`Mortero para ${input.use} ${input.ratio}`, result, [
    `Volumen neto: ${format(netVolume)} m³`,
    `Volumen con desperdicio (${format(input.wastePercent)} %): ${format(grossVolume)} m³`,
  ]);
}

export function masonrySummary(input: MasonryInput, result: CalcResult<MasonryValues>): string {
  const { bricksPerM2, mortarPerM2, mortarVolume, wallThicknessCm } = result.values;
  return finishSummary("Albañilería", result, [
    `${BRICKS[input.brick]?.label} · ${BONDS[input.bond]?.label} · ${format(input.area)} m²`,
    `Espesor de muro: ${format(wallThicknessCm)} cm · Junta: ${format(input.jointCm)} cm`,
    `Rendimiento: ${format(bricksPerM2, 2)} und/m² · ${format(mortarPerM2, 4)} m³ de mortero/m²`,
    `Mortero ${input.mortarRatio} con desperdicio (${format(input.wastePercent)} %): ${format(mortarVolume)} m³`,
  ]);
}

export function steelSummary(input: SteelInput, result: CalcResult<SteelValues>): string {
  const { totalLength, lengthWithWaste, weightKg, netWeightKg, offcutLength, governing } =
    result.values;
  return finishSummary(
    `Acero corrugado ${STEEL_BARS[input.bar]?.diameter ?? ""}`.trimEnd(),
    result,
    [
      `Despiece: ${format(input.pieces, 0)} × ${format(input.pieceLength)} m`,
      `Longitud total: ${format(totalLength)} m · Con desperdicio (${format(input.wastePercent)} %): ${format(lengthWithWaste)} m`,
      governing,
      `Peso del pedido: ${format(weightKg, 1)} kg · Peso neto: ${format(netWeightKg, 1)} kg`,
      `Retazo: ${format(offcutLength)} m`,
    ],
  );
}

export function orderSummary({
  reference,
  items,
  date,
}: {
  reference: string;
  items: readonly OrderItem[];
  date: Date;
}): string {
  if (!items.length) return "";
  const materials = consolidateOrder(items).map((line) => {
    const { label, unit, kg } = line;
    return `• ${label}: ${formatMaterialQuantity(line)} ${unit}${kg === undefined ? "" : ` (${format(kg, 1)} kg)`}`;
  });
  return [
    "*TRAZZO · Pedido de obra*",
    ...(reference.trim() ? [`Obra: ${reference.trim()}`] : []),
    `Fecha: ${date.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" })}`,
    "",
    "*Materiales*",
    ...materials,
    `_${ORDER_ROUNDING_NOTE}_`,
    "",
    "*Partidas*",
    ...items.map(({ label, detail }, index) => `${index + 1}. ${label} — ${detail}`),
    "",
    `Cantidades con desperdicio incluido. ${DOSAGE_REFERENCE_NOTE}`,
  ].join("\n");
}
