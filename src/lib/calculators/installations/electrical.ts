import {
  invalidResult,
  isFiniteNonNegative,
  RNE_WARNING,
  type CalcCheck,
  type CalcResult,
} from "../types";
import {
  BREAKER_AMPS,
  CONDUCTOR_NOTE,
  CONDUCTOR_TABLE,
  CONDUCTOR_TYPES,
  COPPER_RESISTIVITY,
  DEFAULT_FEEDER_OPTIONS,
  DEMAND_REFS,
  DESIGN_CURRENT_FACTOR,
  FEEDER_COORDINATION_REF,
  GROUND_NOTE,
  LOAD_PRESETS,
  SUPPLY_SYSTEMS,
  VOLTAGE_DROP_REF,
  type ConductorType,
  type LoadKind,
  type SupplySystem,
} from "./electrical-tables";

export type DemandCriterion = "cne" | "conservador";

export interface FixedLoad {
  id: string;
  kind: LoadKind;
  label: string;
  watts: number;
  quantity: number;
}

export interface MaxDemandInput {
  area: number;
  loads: FixedLoad[];
  criterion?: DemandCriterion;
}

export interface DemandRow {
  label: string;
  installedW: number;
  factor: number;
  demandW: number;
  note: string;
  ref: string;
}

export interface MaxDemandValues {
  rows: DemandRow[];
  installedW: number;
  maxDemandW: number;
  maxDemandKW: number;
}

export function maxDemand(input: MaxDemandInput): CalcResult<MaxDemandValues> {
  const empty: MaxDemandValues = { rows: [], installedW: 0, maxDemandW: 0, maxDemandKW: 0 };
  if (!input || !isFiniteNonNegative(input.area) || input.area === 0) {
    return invalidResult(empty, "Ingresa un área techada finita y mayor que cero.");
  }
  const { area, loads, criterion = "cne" } = input;
  if (criterion !== "cne" && criterion !== "conservador") {
    return invalidResult(empty, "Selecciona un criterio de demanda válido.");
  }
  if (
    !Array.isArray(loads) ||
    !loads.every(
      (load) =>
        load &&
        Object.hasOwn(LOAD_PRESETS, load.kind) &&
        isFiniteNonNegative(load.watts) &&
        load.watts > 0 &&
        Number.isSafeInteger(load.quantity) &&
        load.quantity > 0,
    )
  ) {
    return invalidResult(
      empty,
      "Ingresa una potencia mayor que cero y una cantidad entera positiva para cada carga.",
    );
  }

  const basicW = 2500 + 1000 * Math.ceil(Math.max(0, area - 90) / 90);
  const hasRange = loads.some(({ kind }) => kind === "cocina");
  let remainingFullDemandW = 6000;
  const rows: DemandRow[] = [
    {
      label: "Carga básica",
      installedW: basicW,
      factor: 1,
      demandW: basicW,
      note: "2,500 W hasta 90 m² y 1,000 W por cada 90 m² adicionales o fracción.",
      ref: DEMAND_REFS.basic,
    },
  ];

  for (const { kind, watts, quantity, label } of loads) {
    const installedW = watts * quantity;
    let demandW = installedW;
    let note = "Potencia al 100 %.";
    let ref: string = DEMAND_REFS.conservative;
    if (kind === "electrobomba") {
      note = "Motor de servicio común al 100 % (criterio TRAZZO).";
      ref = DEMAND_REFS.pump;
    } else if (criterion === "cne") {
      switch (kind) {
        case "aire":
          ref = DEMAND_REFS.air;
          break;
        case "cocina":
          demandW = (6000 + 0.4 * Math.max(0, watts - 12000)) * quantity;
          note = "6,000 W por cocina más 40 % del exceso sobre 12 kW por unidad.";
          ref = DEMAND_REFS.range;
          break;
        default:
          ref = DEMAND_REFS.other;
          if (watts <= 1500) {
            demandW = 0;
            note = "Incluida en carga básica.";
          } else if (hasRange) {
            demandW = installedW * 0.25;
            note = "25 % de la potencia instalada por contar con cocina eléctrica.";
          } else {
            const atFullDemand = Math.min(installedW, remainingFullDemandW);
            demandW = atFullDemand + 0.25 * (installedW - atFullDemand);
            remainingFullDemandW -= atFullDemand;
            note = "100 % hasta 6,000 W acumulados y 25 % del exceso.";
          }
      }
    }
    rows.push({
      label: label || LOAD_PRESETS[kind].label,
      installedW,
      factor: demandW / installedW,
      demandW,
      note,
      ref,
    });
  }

  const installedW = rows.reduce((sum, row) => sum + row.installedW, 0);
  const maxDemandW = rows.reduce((sum, row) => sum + row.demandW, 0);
  if (!Number.isFinite(installedW) || !Number.isFinite(maxDemandW)) {
    return invalidResult(empty, "Las potencias ingresadas exceden el rango de cálculo.");
  }
  return {
    ok: true,
    values: { rows, installedW, maxDemandW, maxDemandKW: maxDemandW / 1000 },
    checks: [],
    warnings: [RNE_WARNING],
  };
}

export interface FeederInput {
  maxDemandW: number;
  system?: SupplySystem;
  powerFactor?: number;
  length?: number;
  conductor?: ConductorType;
  maxDropPercent?: number;
}

export interface FeederValues {
  voltage: number;
  phases: 1 | 3;
  In: number;
  Id: number;
  breaker: { amps: number; poles: 2 | 3; ref: string } | null;
  conductor: {
    type: ConductorType;
    mm2: number;
    awg: string;
    ampacity: number;
    upsizedForDrop: boolean;
    ref: string;
  } | null;
  dropV: number | null;
  dropPercent: number | null;
  description: string;
}

export function feederDesign(input: FeederInput): CalcResult<FeederValues> {
  const empty: FeederValues = {
    voltage: 220,
    phases: 1,
    In: 0,
    Id: 0,
    breaker: null,
    conductor: null,
    dropV: null,
    dropPercent: null,
    description: "",
  };
  if (!input || !isFiniteNonNegative(input.maxDemandW) || input.maxDemandW === 0) {
    return invalidResult(empty, "Ingresa una máxima demanda finita y mayor que cero.");
  }
  const {
    maxDemandW,
    system = DEFAULT_FEEDER_OPTIONS.system,
    powerFactor = DEFAULT_FEEDER_OPTIONS.powerFactor,
    length = DEFAULT_FEEDER_OPTIONS.length,
    conductor: type = DEFAULT_FEEDER_OPTIONS.conductor,
    maxDropPercent = DEFAULT_FEEDER_OPTIONS.maxDropPercent,
  } = input;
  if (!Object.hasOwn(SUPPLY_SYSTEMS, system) || !CONDUCTOR_TYPES.includes(type)) {
    return invalidResult(empty, "Selecciona un sistema eléctrico y un tipo de conductor válidos.");
  }
  if (!isFiniteNonNegative(powerFactor) || powerFactor === 0 || powerFactor > 1) {
    return invalidResult(
      empty,
      "Ingresa un factor de potencia mayor que cero y menor o igual a 1.",
    );
  }
  if (
    !isFiniteNonNegative(length) ||
    !isFiniteNonNegative(maxDropPercent) ||
    maxDropPercent === 0
  ) {
    return invalidResult(
      empty,
      "Ingresa una longitud igual o mayor que cero y un límite de caída de tensión positivo.",
    );
  }

  const { voltage, phases, poles } = SUPPLY_SYSTEMS[system];
  const phaseFactor = phases === 1 ? 1 : Math.sqrt(3);
  const In = maxDemandW / (phaseFactor * voltage * powerFactor);
  const Id = DESIGN_CURRENT_FACTOR * In;
  if (!Number.isFinite(Id))
    return invalidResult(empty, "La corriente de diseño excede el rango de cálculo.");
  const amps = BREAKER_AMPS.find((size) => size >= Id);
  const breaker = amps === undefined ? null : { amps, poles, ref: FEEDER_COORDINATION_REF };
  const values: FeederValues = { ...empty, voltage, phases, In, Id, breaker };
  const checks: CalcCheck[] = [
    {
      label: "Corriente de diseño ≤ ITM",
      pass: Boolean(breaker),
      value: Id,
      limit: breaker?.amps ?? 250,
      ref: FEEDER_COORDINATION_REF,
    },
    {
      label: "Interruptor diferencial",
      pass: true,
      informational: true,
      value: "30 mA en circuitos de tomacorrientes y baños",
      limit: "30 mA",
      ref: "CNE-Utilización",
    },
  ];
  if (!breaker) {
    return {
      ok: false,
      values,
      checks,
      warnings: [
        "La corriente de diseño supera el ITM comercial de 250 A de la tabla.",
        RNE_WARNING,
      ],
    };
  }
  const eligible = CONDUCTOR_TABLE.filter((row) => row[type] >= breaker.amps);
  if (!eligible.length) {
    return {
      ok: false,
      values,
      checks,
      warnings: [
        "Ningún conductor de la tabla tiene ampacidad suficiente para el ITM.",
        RNE_WARNING,
      ],
    };
  }

  const dropCoefficient = (phases === 1 ? 2 : phaseFactor) * Id * COPPER_RESISTIVITY * powerFactor;
  const dropFor = (mm2: number) => (dropCoefficient / mm2) * length;
  const size =
    eligible.find(({ mm2 }) => (dropFor(mm2) / voltage) * 100 <= maxDropPercent) ??
    eligible[eligible.length - 1];
  const dropV = dropFor(size.mm2);
  const dropPercent = (dropV / voltage) * 100;
  if (!Number.isFinite(dropPercent))
    return invalidResult(values, "La caída de tensión excede el rango de cálculo.");
  const withinDrop = dropPercent <= maxDropPercent;
  const ampacity = size[type];
  const upsizedForDrop = size.mm2 > eligible[0].mm2;
  const groundMm2 = Math.min(size.mm2, 16);
  const local = (value: number) => value.toLocaleString("es-PE");
  const description = `${poles} × ${local(size.mm2)} mm² ${type} (${size.awg} AWG) + 1 × ${local(groundMm2)} mm² (T) · ITM ${poles}×${breaker.amps} A`;
  checks.push(
    {
      label: "ITM ≤ ampacidad del conductor",
      pass: true,
      value: breaker.amps,
      limit: ampacity,
      ref: FEEDER_COORDINATION_REF,
    },
    {
      label: "Caída de tensión del alimentador",
      pass: withinDrop,
      value: `${local(dropPercent)} %`,
      limit: `${local(maxDropPercent)} %`,
      ref: VOLTAGE_DROP_REF,
    },
  );
  return {
    ok: withinDrop,
    values: {
      ...values,
      conductor: {
        type,
        mm2: size.mm2,
        awg: size.awg,
        ampacity,
        upsizedForDrop,
        ref: FEEDER_COORDINATION_REF,
      },
      dropV,
      dropPercent,
      description,
    },
    checks,
    warnings: [
      ...(!withinDrop ? ["La caída de tensión excede el límite incluso con 120 mm²."] : []),
      CONDUCTOR_NOTE,
      GROUND_NOTE,
      RNE_WARNING,
    ],
  };
}
