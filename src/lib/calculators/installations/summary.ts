import { RNE_WARNING, type CalcResult } from "../types";
import type { FeederValues, MaxDemandValues } from "./electrical";
import { SUPPLY_SYSTEMS, type SupplySystem } from "./electrical-tables";
import type { DailyDemandValues, HunterValues, PumpValues, StorageValues } from "./sanitary";
import { HAZEN_WILLIAMS_C, STORAGE_FREEBOARD_NOTE } from "./sanitary-tables";

export const INSTALLATIONS_REFERENCE_NOTE =
  "Resultados referenciales. Verifica la normativa vigente antes de usarlos en un expediente.";

export function formatInstallationNumber(value: number, maximumFractionDigits = 3): string {
  return value.toLocaleString("es-PE", { maximumFractionDigits });
}

const format = formatInstallationNumber;

function finishSummary(lines: string[], results: (CalcResult<unknown> | undefined)[]): string {
  const warnings = [...new Set(results.flatMap((result) => result?.warnings ?? []))].filter(
    (warning) => warning !== RNE_WARNING,
  );
  if (warnings.length) lines.push("", ...warnings.map((warning) => `• ${warning}`));
  return [...lines, "", INSTALLATIONS_REFERENCE_NOTE].join("\n");
}

export function sanitarySummary({
  demand,
  storage,
  hunter,
  pump,
}: {
  demand: CalcResult<DailyDemandValues>;
  storage?: CalcResult<StorageValues>;
  hunter: CalcResult<HunterValues>;
  pump?: CalcResult<PumpValues>;
}): string {
  const lines = ["*TRAZZO · Instalaciones sanitarias (IS.010)*"];
  if (demand.ok) {
    const { dailyLiters, dailyM3, basis, ref } = demand.values;
    lines.push(
      `• Dotación diaria: ${format(dailyLiters)} L/d · ${format(dailyM3)} m³/d`,
      `  ${basis} (${ref})`,
    );
  }
  if (storage?.ok) {
    const {
      cisternLiters,
      cisternM3,
      cisternDimensions,
      tankLiters,
      tankM3,
      tankDimensions,
      commercialTankLiters,
      fireReserveLiters,
      fireReserveDestination,
      ref,
    } = storage.values;
    for (const { label, liters, m3, dimensions } of [
      { label: "Cisterna", liters: cisternLiters, m3: cisternM3, dimensions: cisternDimensions },
      { label: "Tanque elevado", liters: tankLiters, m3: tankM3, dimensions: tankDimensions },
    ]) {
      if (!dimensions) continue;
      const { length, width, usefulHeight, totalHeight, freeboard } = dimensions;
      lines.push(
        `• ${label}: ${format(liters)} L · ${format(m3)} m³ (${ref})`,
        `  ${format(length)} × ${format(width)} × ${format(usefulHeight)} m útiles · altura total ${format(totalHeight)} m · borde libre ${format(freeboard)} m (${STORAGE_FREEBOARD_NOTE})`,
      );
    }
    if (tankDimensions) {
      lines.push(
        `• Tanque comercial: ${commercialTankLiters ? format(commercialTankLiters) + " L" : "módulos/tanque de concreto"}`,
      );
    }
    if (fireReserveDestination) {
      lines.push(
        `• Reserva contra incendio: ${format(fireReserveLiters)} L en ${fireReserveDestination}`,
      );
    }
  }
  if (hunter.values.totalUH > 0) {
    const { totalUH, flowLps, column, pipe, headLoss, ref } = hunter.values;
    lines.push(
      `• Hunter: ${format(totalUH)} UH · ${format(flowLps)} L/s · columna ${column === "valvula" ? "válvula" : "tanque"} (${ref})`,
    );
    if (pipe)
      lines.push(
        `• Tubería PVC SAP Clase 10: ${pipe.nominal} · ${format(pipe.velocity)} m/s (${pipe.ref})`,
      );
    if (headLoss)
      lines.push(
        `• Pérdida de carga: ${format(headLoss.meters)} m · S = ${format(headLoss.slope, 5)} m/m · C = ${HAZEN_WILLIAMS_C}`,
      );
  }
  if (pump?.ok)
    lines.push(
      `• Bombeo: ${format(pump.values.flowLps)} L/s · llenado en ≤ 2 h (${pump.values.ref})`,
    );
  return finishSummary(lines, [demand, storage, hunter, pump]);
}

export function electricalSummary({
  demand,
  feeder,
  system,
}: {
  demand: CalcResult<MaxDemandValues>;
  feeder?: CalcResult<FeederValues>;
  system?: SupplySystem;
}): string {
  const lines = ["*TRAZZO · Instalaciones eléctricas (EM.010)*"];
  if (demand.ok) {
    lines.push("", "*Cuadro de cargas*");
    for (const { label, installedW, factor, demandW, ref } of demand.values.rows) {
      lines.push(
        `• ${label}: ${format(installedW)} W × ${format(factor, 4)} = ${format(demandW)} W (${ref})`,
      );
    }
    lines.push(
      `• Potencia total instalada: ${format(demand.values.installedW)} W`,
      `• Máxima demanda: ${format(demand.values.maxDemandW)} W · ${format(demand.values.maxDemandKW)} kW`,
    );
  }
  if (feeder && feeder.values.Id > 0) {
    const { voltage, phases, In, Id, description, dropV, dropPercent, conductor } = feeder.values;
    lines.push(
      "",
      "*Alimentador y protección*",
      `• Sistema: ${system ? SUPPLY_SYSTEMS[system].label : `${voltage} V · ${phases} ${phases === 1 ? "fase" : "fases"}`}`,
      `• In: ${format(In, 2)} A · Id: ${format(Id, 2)} A`,
    );
    if (description) lines.push(`• ${description}`);
    if (conductor?.upsizedForDrop) lines.push("• Sección aumentada por caída de tensión");
    if (dropV !== null && dropPercent !== null)
      lines.push(`• Caída de tensión: ${format(dropV, 2)} V · ${format(dropPercent, 2)} %`);
  }
  return finishSummary(lines, [demand, feeder]);
}
