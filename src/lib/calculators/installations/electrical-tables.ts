export const LOAD_PRESETS = {
  cocina: { label: "Cocina eléctrica", watts: 8000 },
  terma: { label: "Terma", watts: 1500 },
  aire: { label: "Aire acondicionado", watts: 1200 },
  electrobomba: { label: "Electrobomba 0.5 HP", watts: 750 },
  secadora: { label: "Secadora", watts: 5000 },
  otra: { label: "Otra carga", watts: 0 },
} as const;
export type LoadKind = keyof typeof LOAD_PRESETS;
export const DEMAND_REFS = {
  basic: "CNE-Utilización · 050-200 1) a) i–ii",
  air: "CNE-Utilización · 050-200 1) a) iii",
  range: "CNE-Utilización · 050-200 1) a) iv",
  other: "CNE-Utilización · 050-200 1) a) vi",
  pump: "Criterio TRAZZO",
  conservative: "Criterio conservador",
} as const;

export const SUPPLY_SYSTEMS = {
  "1f-220": { voltage: 220, phases: 1, poles: 2, label: "Monofásico 220 V" },
  "3f-380": { voltage: 380, phases: 3, poles: 3, label: "Trifásico 380/220 V" },
  "3f-220": { voltage: 220, phases: 3, poles: 3, label: "Trifásico 220 V" },
} as const;
export type SupplySystem = keyof typeof SUPPLY_SYSTEMS;
export const BREAKER_AMPS = [
  10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 225, 250,
] as const;

export const CONDUCTOR_TYPES = ["NH-80", "THW-90"] as const;
export type ConductorType = (typeof CONDUCTOR_TYPES)[number];
// Cobre en tubo, hasta tres conductores, a 30 °C.
export const CONDUCTOR_TABLE = [
  { mm2: 2.5, awg: "14", "NH-80": 25, "THW-90": 28 },
  { mm2: 4, awg: "12", "NH-80": 34, "THW-90": 37 },
  { mm2: 6, awg: "10", "NH-80": 42, "THW-90": 46 },
  { mm2: 10, awg: "8", "NH-80": 58, "THW-90": 64 },
  { mm2: 16, awg: "6", "NH-80": 78, "THW-90": 85 },
  { mm2: 25, awg: "4", "NH-80": 103, "THW-90": 113 },
  { mm2: 35, awg: "2", "NH-80": 126, "THW-90": 138 },
  { mm2: 50, awg: "1/0", "NH-80": 153, "THW-90": 168 },
  { mm2: 70, awg: "2/0", "NH-80": 192, "THW-90": 210 },
  { mm2: 95, awg: "3/0", "NH-80": 230, "THW-90": 252 },
  { mm2: 120, awg: "4/0", "NH-80": 266, "THW-90": 292 },
] as const;

export const COPPER_RESISTIVITY = 0.0175;
export const DESIGN_CURRENT_FACTOR = 1.25;
export const FEEDER_COORDINATION_REF = "CNE-Utilización · Coordinación del alimentador";
export const VOLTAGE_DROP_REF = "CNE-Utilización · 050-102";
export const CONDUCTOR_NOTE =
  "Capacidades referenciales para cobre en tubo, hasta 3 conductores a 30 °C. Verificar con catálogo del fabricante.";
export const GROUND_NOTE = "Sección del conductor de tierra referencial.";
export const DEFAULT_FEEDER_OPTIONS = {
  system: "1f-220",
  powerFactor: 0.9,
  length: 15,
  conductor: "NH-80",
  maxDropPercent: 2.5,
} as const;
