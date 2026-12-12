import {
  invalidResult,
  isFiniteNonNegative,
  RNE_WARNING,
  type CalcCheck,
  type CalcResult,
} from "../types";
import {
  APARTMENT_DEMAND_ROWS,
  AREA_DEMAND_RATE,
  COMMERCIAL_TANK_LITERS,
  COMMERCE_MINIMUM_LITERS,
  DAILY_DEMAND_REFS,
  FIXTURE_REFS,
  HAZEN_WILLIAMS_C,
  HUNTER_FIXTURES,
  HUNTER_FLOW_REF,
  HUNTER_FLOW_TABLE,
  MIN_PIPE_VELOCITY,
  PIPE_PRESSURE,
  PIPE_REF,
  PIPE_VELOCITY_REF,
  PUMP_REF,
  PVC_PIPES,
  RESTAURANT_DEMAND,
  SINGLE_FAMILY_DEMAND,
  STORAGE_ASPECT_RATIO,
  STORAGE_FREEBOARD_M,
  STORAGE_GRID_M,
  STORAGE_REF,
  type BedroomCount,
  type FixtureId,
  type HunterColumn,
  type HunterUse,
} from "./sanitary-tables";

export type DailyDemandInput =
  | { kind: "unifamiliar"; lotArea: number }
  | { kind: "multifamiliar"; units: Partial<Record<BedroomCount, number>> }
  | { kind: "oficinas" | "comercio"; usefulArea: number }
  | { kind: "restaurante"; diningArea: number };

export interface DailyDemandValues {
  dailyLiters: number;
  dailyM3: number;
  basis: string;
  ref: string;
}

const RESIDENTIAL_WARNING =
  "La modificación de la IS.010 (RM N° 0107-2025-VIVIENDA) introduce dotación por persona según clima; compárala en la calculadora Dotación de agua.";

function positive(value: number): boolean {
  return isFiniteNonNegative(value) && value > 0;
}

function dailyResult(
  dailyLiters: number,
  basis: string,
  kind: DailyDemandInput["kind"],
): CalcResult<DailyDemandValues> {
  const ref = DAILY_DEMAND_REFS[kind];
  if (!positive(dailyLiters)) {
    return invalidResult(
      { dailyLiters: 0, dailyM3: 0, basis: "", ref },
      "La dotación calculada debe ser finita y mayor que cero.",
    );
  }
  const residential = kind === "unifamiliar" || kind === "multifamiliar";
  return {
    ok: true,
    values: { dailyLiters, dailyM3: dailyLiters / 1000, basis, ref },
    checks: [],
    warnings: residential ? [RESIDENTIAL_WARNING, RNE_WARNING] : [RNE_WARNING],
  };
}

export function dailyDemand(input: DailyDemandInput): CalcResult<DailyDemandValues> {
  const empty = { dailyLiters: 0, dailyM3: 0, basis: "", ref: "IS.010 · 2.2" };
  const areaError = "Ingresa un área finita y mayor que cero.";
  switch (input?.kind) {
    case "unifamiliar": {
      if (!positive(input.lotArea)) return invalidResult(empty, areaError);
      const tier = SINGLE_FAMILY_DEMAND.find(([maxArea]) => input.lotArea <= maxArea);
      return tier
        ? dailyResult(tier[1], `Lote de hasta ${tier[0].toLocaleString("es-PE")} m²`, input.kind)
        : dailyResult(
            5000 + 100 * Math.ceil((input.lotArea - 3000) / 100),
            "5,000 L/d más 100 L/d por cada 100 m² adicionales o fracción",
            input.kind,
          );
    }
    case "multifamiliar": {
      const parts: string[] = [];
      let dailyLiters = 0;
      for (const [key, liters] of APARTMENT_DEMAND_ROWS) {
        const count = input.units?.[key] ?? 0;
        if (!Number.isSafeInteger(count) || count < 0) {
          return invalidResult(
            empty,
            "Ingresa cantidades enteras de departamentos, iguales o mayores que cero.",
          );
        }
        if (!count) continue;
        dailyLiters += count * liters;
        parts.push(
          `${count.toLocaleString("es-PE")} × ${liters.toLocaleString("es-PE")} L/d (${key.slice(-1)} dorm.)`,
        );
      }
      if (!parts.length) return invalidResult(empty, "Agrega al menos un departamento.");
      return dailyResult(dailyLiters, parts.join(" + "), input.kind);
    }
    case "oficinas":
    case "comercio": {
      if (!positive(input.usefulArea)) return invalidResult(empty, areaError);
      const liters = input.usefulArea * AREA_DEMAND_RATE;
      return input.kind === "comercio"
        ? dailyResult(
            Math.max(liters, COMMERCE_MINIMUM_LITERS),
            "Mercancías secas · 6 L/d por m² de área útil · mínimo 500 L/d",
            input.kind,
          )
        : dailyResult(liters, "6 L/d por m² de área útil", input.kind);
    }
    case "restaurante": {
      if (!positive(input.diningArea)) return invalidResult(empty, areaError);
      const tier = RESTAURANT_DEMAND.find(({ maxArea }) => input.diningArea <= maxArea)!;
      return dailyResult(
        tier.perArea ? tier.amount * input.diningArea : tier.amount,
        tier.perArea
          ? `${tier.amount} L/d por m² de comedor`
          : "Comedor de hasta 40 m² · dotación fija",
        input.kind,
      );
    }
    default:
      return invalidResult(empty, "Selecciona un tipo de edificación válido.");
  }
}

export type StorageSystem = "cisterna-tanque" | "solo-cisterna" | "solo-tanque";

export interface StorageOptions {
  system?: StorageSystem;
  fireReserveLiters?: number;
  cisternUsefulHeight?: number;
  tankUsefulHeight?: number;
}

export const DEFAULT_STORAGE_OPTIONS = {
  system: "cisterna-tanque",
  fireReserveLiters: 0,
  cisternUsefulHeight: 1.5,
  tankUsefulHeight: 1,
} as const satisfies StorageOptions;

export interface ReservoirDimensions {
  length: number;
  width: number;
  usefulHeight: number;
  freeboard: number;
  totalHeight: number;
  usefulM3: number;
}

export interface StorageValues {
  cisternLiters: number;
  cisternM3: number;
  cisternDimensions: ReservoirDimensions | null;
  tankLiters: number;
  tankM3: number;
  tankDimensions: ReservoirDimensions | null;
  commercialTankLiters: number | null;
  fireReserveLiters: number;
  fireReserveDestination: "cisterna" | "tanque" | null;
  ref: string;
}

function roundUpSide(meters: number): number {
  return Math.ceil(meters / STORAGE_GRID_M) / (1 / STORAGE_GRID_M);
}

function reservoirDimensions(m3: number, usefulHeight: number): ReservoirDimensions {
  const exactWidth = Math.sqrt(m3 / (usefulHeight * STORAGE_ASPECT_RATIO));
  const width = roundUpSide(exactWidth);
  let length = roundUpSide(STORAGE_ASPECT_RATIO * exactWidth);
  const usefulM3 = width * length * usefulHeight;
  // A grid-aligned result can undershoot by a floating-point rounding error.
  if (usefulM3 < m3) length += STORAGE_GRID_M;
  return {
    length,
    width,
    usefulHeight,
    freeboard: STORAGE_FREEBOARD_M,
    totalHeight: usefulHeight + STORAGE_FREEBOARD_M,
    usefulM3: width * length * usefulHeight,
  };
}

export function storageDesign(
  dailyLiters: number,
  options: StorageOptions = {},
): CalcResult<StorageValues> {
  const empty: StorageValues = {
    cisternLiters: 0,
    cisternM3: 0,
    cisternDimensions: null,
    tankLiters: 0,
    tankM3: 0,
    tankDimensions: null,
    commercialTankLiters: null,
    fireReserveLiters: 0,
    fireReserveDestination: null,
    ref: STORAGE_REF,
  };
  if (!positive(dailyLiters))
    return invalidResult(empty, "Ingresa una dotación diaria mayor que cero.");
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    return invalidResult(empty, "Selecciona un sistema de almacenamiento válido.");
  }

  const {
    system = DEFAULT_STORAGE_OPTIONS.system,
    fireReserveLiters = DEFAULT_STORAGE_OPTIONS.fireReserveLiters,
    cisternUsefulHeight = DEFAULT_STORAGE_OPTIONS.cisternUsefulHeight,
    tankUsefulHeight = DEFAULT_STORAGE_OPTIONS.tankUsefulHeight,
  } = options;

  if (system !== "cisterna-tanque" && system !== "solo-cisterna" && system !== "solo-tanque") {
    return invalidResult(empty, "Selecciona un sistema de almacenamiento válido.");
  }
  const ref = system === "cisterna-tanque" ? "IS.010 · 2.4 e)" : STORAGE_REF;
  const hasCistern = system !== "solo-tanque";
  const hasTank = system !== "solo-cisterna";
  if ((hasCistern && !positive(cisternUsefulHeight)) || (hasTank && !positive(tankUsefulHeight))) {
    return invalidResult(empty, "Ingresa alturas útiles finitas y mayores que cero.");
  }
  if (!isFiniteNonNegative(fireReserveLiters)) {
    return invalidResult(
      empty,
      "Ingresa una reserva contra incendio finita, igual o mayor que cero.",
    );
  }

  const cisternBase = system === "cisterna-tanque" ? dailyLiters * 0.75 : dailyLiters;
  const tankBase = Math.max(system === "cisterna-tanque" ? dailyLiters / 3 : dailyLiters, 1000);
  const cisternLiters = hasCistern ? cisternBase + fireReserveLiters : 0;
  const tankLiters = hasTank ? tankBase + (hasCistern ? 0 : fireReserveLiters) : 0;
  const cisternM3 = cisternLiters / 1000;
  const tankM3 = tankLiters / 1000;
  const cisternDimensions = hasCistern ? reservoirDimensions(cisternM3, cisternUsefulHeight) : null;
  const tankDimensions = hasTank ? reservoirDimensions(tankM3, tankUsefulHeight) : null;

  const checks: CalcCheck[] = [];
  for (const { label, required, dimensions } of [
    {
      label: "Volumen útil de la cisterna",
      required: cisternM3,
      dimensions: cisternDimensions,
    },
    {
      label: "Volumen útil del tanque elevado",
      required: tankM3,
      dimensions: tankDimensions,
    },
  ]) {
    if (!dimensions) continue;
    if (!positive(dimensions.usefulM3)) {
      return invalidResult(empty, "Las dimensiones calculadas están fuera del rango disponible.");
    }
    checks.push({
      label,
      pass: dimensions.usefulM3 >= required,
      value: dimensions.usefulM3.toLocaleString("es-PE", { maximumFractionDigits: 3 }) + " m³",
      limit: required.toLocaleString("es-PE", { maximumFractionDigits: 3 }) + " m³",
      ref,
    });
  }
  const commercialTankLiters = hasTank
    ? (COMMERCIAL_TANK_LITERS.find((liters) => liters >= tankLiters) ?? null)
    : null;
  return {
    ok: checks.every(({ pass }) => pass),
    values: {
      cisternLiters,
      cisternM3,
      cisternDimensions,
      tankLiters,
      tankM3,
      tankDimensions,
      commercialTankLiters,
      fireReserveLiters,
      fireReserveDestination: fireReserveLiters > 0 ? (hasCistern ? "cisterna" : "tanque") : null,
      ref,
    },
    checks,
    warnings: [RNE_WARNING],
  };
}

export interface PumpValues {
  flowLps: number;
  fillFlowLps: number;
  ref: string;
}

export function pumpFlow(hunterLps: number, tankLiters: number): CalcResult<PumpValues> {
  const ref = PUMP_REF;
  if (!positive(hunterLps) || !positive(tankLiters)) {
    return invalidResult(
      { flowLps: 0, fillFlowLps: 0, ref },
      "Ingresa el gasto probable y el volumen del tanque para estimar el bombeo.",
    );
  }
  const fillFlowLps = tankLiters / 7200;
  const flowLps = Math.max(hunterLps, fillFlowLps);
  return {
    ok: true,
    values: { flowLps, fillFlowLps, ref },
    checks: [
      {
        label: "Caudal referencial de bombeo",
        informational: true,
        pass: true,
        ref,
        value: `${flowLps.toLocaleString("es-PE", { maximumFractionDigits: 3 })} L/s · llenado del tanque en ≤ 2 h`,
        limit: "2 h",
      },
    ],
    warnings: [RNE_WARNING],
  };
}

export interface HunterInput {
  use: HunterUse;
  counts: Partial<Record<FixtureId, number>>;
  length?: number;
}

interface HunterPipe {
  nominal: string;
  mm: number;
  innerDiameterMm: number;
  velocity: number;
  maxVelocity: number;
  ref: string;
}

export interface HunterValues {
  totalUH: number;
  column: HunterColumn;
  flowLps: number;
  pipe: HunterPipe | null;
  headLoss?: { slope: number; meters: number; ref: string };
  breakdown: {
    id: FixtureId;
    label: string;
    count: number;
    uh: number;
    subtotal: number;
    ref: string;
  }[];
  ref: string;
}

function interpolateHunter(totalUH: number, column: HunterColumn): number {
  const index = column === "tanque" ? 1 : 2;
  let previous: { uh: number; flow: number } | undefined;
  for (const row of HUNTER_FLOW_TABLE) {
    const [uh] = row;
    const flow = row[index];
    if (flow === null) continue;
    if (totalUH <= uh) {
      return previous
        ? previous.flow + ((flow - previous.flow) * (totalUH - previous.uh)) / (uh - previous.uh)
        : flow;
    }
    previous = { uh, flow };
  }
  return previous!.flow;
}

export function hunterFlow(input: HunterInput): CalcResult<HunterValues> {
  const empty: HunterValues = {
    totalUH: 0,
    column: "tanque",
    flowLps: 0,
    pipe: null,
    breakdown: [],
    ref: HUNTER_FLOW_REF,
  };
  if (input?.use !== "privado" && input?.use !== "publico") {
    return invalidResult(empty, "Selecciona el uso de los aparatos sanitarios.");
  }
  const { use, counts, length = 0 } = input;
  if (!isFiniteNonNegative(length))
    return invalidResult(empty, "Ingresa una longitud de tubería finita, igual o mayor que cero.");

  let totalUH = 0;
  let column: HunterColumn = "tanque";
  const breakdown: HunterValues["breakdown"] = [];
  for (const fixture of HUNTER_FIXTURES) {
    const uh = fixture[use];
    if (uh === null) continue;
    const count = counts?.[fixture.id] ?? 0;
    if (!Number.isSafeInteger(count) || count < 0)
      return invalidResult(
        empty,
        "Ingresa cantidades enteras de aparatos, iguales o mayores que cero.",
      );
    if (count === 0) continue;
    const subtotal = uh * count;
    totalUH += subtotal;
    if (fixture.type === "valvula") column = "valvula";
    breakdown.push({
      id: fixture.id,
      label: fixture.label,
      count,
      uh,
      subtotal,
      ref: FIXTURE_REFS[use],
    });
  }
  if (!totalUH) return invalidResult(empty, "Agrega al menos un aparato");
  if (!Number.isSafeInteger(totalUH))
    return invalidResult(empty, "Las unidades Hunter exceden el rango de cálculo.");

  const flowLps = interpolateHunter(totalUH, column);
  const flowM3s = flowLps / 1000;
  const pipe =
    PVC_PIPES.map((size) => ({
      ...size,
      velocity: flowM3s / (Math.PI * (size.innerDiameterMm / 2000) ** 2),
      ref: PIPE_REF,
    })).find(({ velocity, maxVelocity }) => velocity <= maxVelocity) ?? null;
  const values: HunterValues = { totalUH, column, flowLps, pipe, breakdown, ref: HUNTER_FLOW_REF };
  const checks: CalcCheck[] = [];
  const warnings = [RNE_WARNING];
  if (totalUH > HUNTER_FLOW_TABLE[HUNTER_FLOW_TABLE.length - 1][0]) {
    warnings.push("Fuera de tabla: usa el método de Hunter ampliado o cálculo detallado");
  }

  if (pipe) {
    const velocity = `${pipe.velocity.toLocaleString("es-PE", { maximumFractionDigits: 3 })} m/s`;
    checks.push(
      {
        label: "Velocidad máxima en la tubería",
        pass: true,
        value: velocity,
        limit: `${pipe.maxVelocity} m/s`,
        ref: PIPE_VELOCITY_REF,
      },
      {
        label: "Velocidad mínima en la tubería (0.60 m/s)",
        pass: pipe.velocity >= MIN_PIPE_VELOCITY,
        informational: true,
        value: velocity,
        limit: "0.60 m/s",
        ref: PIPE_VELOCITY_REF,
      },
    );
    if (pipe.velocity < MIN_PIPE_VELOCITY)
      warnings.push("La velocidad es menor que 0.60 m/s; revisa el riesgo de sedimentación.");
    if (length > 0) {
      const slope =
        (10.674 * flowM3s ** 1.852) /
        (HAZEN_WILLIAMS_C ** 1.852 * (pipe.innerDiameterMm / 1000) ** 4.87);
      const meters = length * slope;
      const ref = "Hazen-Williams · C = 150";
      values.headLoss = { slope, meters, ref };
      checks.push({
        label: "Pérdida de carga por fricción",
        pass: true,
        informational: true,
        ref,
        limit: "Referencial",
        value: `S = ${slope.toLocaleString("es-PE", { maximumFractionDigits: 5 })} m/m · hf = ${meters.toLocaleString("es-PE", { maximumFractionDigits: 3 })} m`,
      });
    }
  } else {
    warnings.push("Ningún diámetro de la tabla cumple la velocidad máxima.");
  }
  checks.push({
    label: "Presiones de referencia",
    pass: true,
    informational: true,
    ref: PIPE_PRESSURE.ref,
    value: `Mínima de salida ${PIPE_PRESSURE.minOutletM.toFixed(2)} m · máxima estática ${PIPE_PRESSURE.maxStaticM} m`,
    limit: "Referencial",
  });
  return { ok: Boolean(pipe), values, checks, warnings };
}
