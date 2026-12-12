export const DAILY_DEMAND_REFS = {
  unifamiliar: "IS.010 · 2.2 a)",
  multifamiliar: "IS.010 · 2.2 b)",
  restaurante: "IS.010 · 2.2 f)",
  oficinas: "IS.010 · 2.2 i)",
  comercio: "IS.010 · 2.2 j)",
} as const;

// Área máxima del lote (m²) y dotación (L/día).
export const SINGLE_FAMILY_DEMAND = [
  [200, 1500],
  [300, 1700],
  [400, 1900],
  [500, 2100],
  [600, 2200],
  [700, 2300],
  [800, 2400],
  [900, 2500],
  [1000, 2600],
  [1200, 2800],
  [1400, 3000],
  [1700, 3400],
  [2000, 3800],
  [2500, 4500],
  [3000, 5000],
] as const;

export const APARTMENT_DEMAND = {
  bedrooms1: 500,
  bedrooms2: 850,
  bedrooms3: 1200,
  bedrooms4: 1350,
  bedrooms5: 1500,
} as const;
export type BedroomCount = keyof typeof APARTMENT_DEMAND;
export const APARTMENT_DEMAND_ROWS = Object.entries(APARTMENT_DEMAND) as [BedroomCount, number][];

export const AREA_DEMAND_RATE = 6;
export const COMMERCE_MINIMUM_LITERS = 500;
export const RESTAURANT_DEMAND = [
  { maxArea: 40, amount: 2000, perArea: false },
  { maxArea: 100, amount: 50, perArea: true },
  { maxArea: Infinity, amount: 40, perArea: true },
] as const;

export const STORAGE_REF = "IS.010 · 2.4";
export const PUMP_REF = "IS.010 · 2.5";
export const STORAGE_ASPECT_RATIO = 1.5;
export const STORAGE_FREEBOARD_M = 0.45;
export const STORAGE_FREEBOARD_NOTE = "referencial: entrada + rebose + ventilación";
export const STORAGE_GRID_M = 0.05;
export const COMMERCIAL_TANK_LITERS = [600, 1100, 2500, 5000, 10000] as const;

export type HunterUse = "privado" | "publico";
export type HunterColumn = "tanque" | "valvula";
export const FIXTURE_REFS = {
  privado: "IS.010 · Anexo 1",
  publico: "IS.010 · Anexo 2",
} as const;

export const HUNTER_FIXTURES = [
  { id: "inodoro-tanque", label: "Inodoro con tanque", privado: 3, publico: 5, type: "tanque" },
  {
    id: "inodoro-valvula",
    label: "Inodoro con válvula (fluxómetro)",
    privado: 6,
    publico: 8,
    type: "valvula",
  },
  { id: "lavatorio", label: "Lavatorio", privado: 1, publico: 2, type: null },
  { id: "ducha", label: "Ducha", privado: 2, publico: 4, type: null },
  { id: "tina", label: "Tina", privado: 2, publico: 4, type: null },
  { id: "bide", label: "Bidé", privado: 1, publico: null, type: null },
  { id: "lavadero-cocina", label: "Lavadero de cocina", privado: 3, publico: 4, type: null },
  { id: "lavadero-ropa", label: "Lavadero de ropa", privado: 3, publico: null, type: null },
  {
    id: "urinario-tanque",
    label: "Urinario con tanque",
    privado: null,
    publico: 3,
    type: "tanque",
  },
  {
    id: "urinario-valvula",
    label: "Urinario con válvula",
    privado: null,
    publico: 5,
    type: "valvula",
  },
  { id: "bebedero", label: "Bebedero", privado: null, publico: 1, type: null },
  { id: "botadero", label: "Botadero", privado: null, publico: 3, type: null },
] as const;
export type FixtureId = (typeof HUNTER_FIXTURES)[number]["id"];

export const HUNTER_FLOW_REF = "IS.010 · Anexo 3";
// UH, gasto con tanque y gasto con válvula (L/s).
export const HUNTER_FLOW_TABLE = [
  [3, 0.12, null],
  [4, 0.16, null],
  [5, 0.23, 0.91],
  [6, 0.25, 0.94],
  [7, 0.28, 0.97],
  [8, 0.29, 1.0],
  [9, 0.32, 1.03],
  [10, 0.34, 1.06],
  [12, 0.38, 1.12],
  [14, 0.42, 1.17],
  [16, 0.46, 1.22],
  [18, 0.5, 1.27],
  [20, 0.54, 1.33],
  [22, 0.58, 1.37],
  [24, 0.61, 1.42],
  [26, 0.67, 1.45],
  [28, 0.71, 1.51],
  [30, 0.75, 1.55],
  [32, 0.79, 1.59],
  [34, 0.82, 1.63],
  [36, 0.85, 1.67],
  [38, 0.88, 1.7],
  [40, 0.91, 1.74],
  [42, 0.95, 1.78],
  [44, 1.0, 1.82],
  [46, 1.03, 1.84],
  [48, 1.09, 1.92],
  [50, 1.13, 1.97],
  [55, 1.19, 2.04],
  [60, 1.25, 2.11],
  [65, 1.31, 2.17],
  [70, 1.36, 2.23],
  [75, 1.41, 2.29],
  [80, 1.45, 2.35],
  [85, 1.5, 2.4],
  [90, 1.56, 2.45],
  [95, 1.62, 2.5],
  [100, 1.67, 2.55],
  [110, 1.75, 2.6],
  [120, 1.83, 2.72],
  [130, 1.91, 2.8],
  [140, 1.98, 2.85],
  [150, 2.06, 2.95],
  [160, 2.14, 3.04],
  [170, 2.22, 3.12],
  [180, 2.29, 3.2],
  [190, 2.37, 3.25],
  [200, 2.45, 3.36],
  [210, 2.53, 3.44],
  [220, 2.6, 3.51],
  [230, 2.65, 3.58],
  [240, 2.75, 3.65],
  [250, 2.84, 3.71],
  [260, 2.91, 3.79],
  [270, 2.99, 3.87],
  [280, 3.07, 3.94],
  [290, 3.15, 4.04],
  [300, 3.32, 4.12],
  [320, 3.37, 4.24],
  [340, 3.52, 4.35],
  [360, 3.67, 4.46],
  [380, 3.83, 4.57],
  [400, 3.97, 4.66],
  [420, 4.12, 4.77],
  [440, 4.27, 4.88],
  [460, 4.42, 4.99],
  [480, 4.57, 5.1],
  [500, 4.71, 5.21],
  [550, 5.02, 5.47],
  [600, 5.34, 5.74],
] as const;

export const PIPE_REF = "NTP 399.002";
export const PIPE_VELOCITY_REF = "IS.010 · 2.3";
export const MIN_PIPE_VELOCITY = 0.6;
export const HAZEN_WILLIAMS_C = 150;
export const PIPE_PRESSURE = { minOutletM: 2, maxStaticM: 50, ref: PIPE_VELOCITY_REF } as const;
export const PVC_PIPES = [
  { nominal: '1/2"', mm: 15, innerDiameterMm: 17.4, maxVelocity: 1.9 },
  { nominal: '3/4"', mm: 20, innerDiameterMm: 22.9, maxVelocity: 2.2 },
  { nominal: '1"', mm: 25, innerDiameterMm: 29.4, maxVelocity: 2.48 },
  { nominal: '1 1/4"', mm: 32, innerDiameterMm: 38.0, maxVelocity: 2.85 },
  { nominal: '1 1/2"', mm: 40, innerDiameterMm: 43.4, maxVelocity: 3.0 },
  { nominal: '2"', mm: 50, innerDiameterMm: 54.2, maxVelocity: 3.0 },
  { nominal: '2 1/2"', mm: 65, innerDiameterMm: 66.0, maxVelocity: 3.0 },
  { nominal: '3"', mm: 80, innerDiameterMm: 80.1, maxVelocity: 3.0 },
  { nominal: '4"', mm: 100, innerDiameterMm: 103.2, maxVelocity: 3.0 },
] as const;
