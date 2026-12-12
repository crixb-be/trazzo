import { A090_CODE } from "@/data/norms/a090";
import { A040_CODE, MINEDU208_CODE } from "@/data/norms/education";
import { NTS113_CODE } from "@/data/norms/nts113";
import { isVerifiedSource } from "@/data/rne/verification";
import { RNE_CARDS, type RneCard } from "@/data/seed-rne";

export type NormGroup =
  "Generales" | "Arquitectura" | "Estructuras" | "Instalaciones" | "Complementaria";

export interface OfficialLink {
  label: string;
  href: `https://${string}`;
}

export interface LibraryNorm {
  code: string;
  title: string;
  group: NormGroup;
  issuer: "MVCS" | "MINSA" | "MINEDU";
  isRne: boolean;
  cardCount: number;
  latestResolution: string | null;
  verifiedCount: number;
  pendingCount: number;
  officialLinks: readonly OfficialLink[];
}

const rneLinks: OfficialLink[] = [
  {
    label: "Normas del RNE · SENCICO (gob.pe)",
    href: "https://www.gob.pe/institucion/sencico/informes-publicaciones/887225-normas-del-reglamento-nacional-de-edificaciones-rne",
  },
  {
    label: "Normas legales · Ministerio de Vivienda",
    href: "https://www.gob.pe/institucion/vivienda/normas-legales",
  },
];
const elPeruano: OfficialLink = {
  label: "Buscar modificaciones en El Peruano",
  href: "https://busquedas.elperuano.pe/",
};
const vivienda: OfficialLink = {
  label: "Texto oficial A.020 (R.M. 188-2021-VIVIENDA)",
  href: "https://cdn.www.gob.pe/uploads/document/file/2366561/36%20A.020%20VIVIENDA%20-%20RM%20N%C2%BA%20188-2021-VIVIENDA.pdf",
};

const norms = [
  ["G.010", "Consideraciones Básicas", "Generales", "MVCS"],
  ["G.020", "Principios Generales", "Generales", "MVCS"],
  ["G.040", "Definiciones", "Generales", "MVCS"],
  ["A.010", "Condiciones Generales de Diseño", "Arquitectura", "MVCS"],
  ["A.020", "Vivienda", "Arquitectura", "MVCS"],
  ["A.030", "Hospedaje", "Arquitectura", "MVCS"],
  [A040_CODE, "Educación", "Arquitectura", "MVCS"],
  ["A.050", "Salud", "Arquitectura", "MVCS"],
  ["A.060", "Industria", "Arquitectura", "MVCS"],
  ["A.070", "Comercio", "Arquitectura", "MVCS"],
  ["A.080", "Oficinas", "Arquitectura", "MVCS"],
  [A090_CODE, "Servicios Comunales", "Arquitectura", "MVCS"],
  ["A.100", "Recreación y Deportes", "Arquitectura", "MVCS"],
  ["A.110", "Transportes y Comunicaciones", "Arquitectura", "MVCS"],
  ["A.120", "Accesibilidad Universal en Edificaciones", "Arquitectura", "MVCS"],
  ["A.130", "Requisitos de Seguridad", "Arquitectura", "MVCS"],
  ["E.020", "Cargas", "Estructuras", "MVCS"],
  ["E.030", "Diseño Sismorresistente", "Estructuras", "MVCS"],
  ["E.060", "Concreto Armado", "Estructuras", "MVCS"],
  ["IS.010", "Instalaciones Sanitarias para Edificaciones", "Instalaciones", "MVCS"],
  [
    MINEDU208_CODE,
    "Criterios de Diseño para Locales Educativos de Primaria y Secundaria",
    "Complementaria",
    "MINEDU",
  ],
  [
    NTS113_CODE,
    "Infraestructura y Equipamiento de los Establecimientos de Salud del Primer Nivel de Atención",
    "Complementaria",
    "MINSA",
  ],
] as const satisfies readonly (readonly [string, string, NormGroup, LibraryNorm["issuer"]])[];

function resolutionDate(resolution: string): number {
  const dates = Array.from(resolution.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g));
  return Math.max(0, ...dates.map(([, day, month, year]) => Number(year + month + day)));
}

function latestResolution(cards: readonly RneCard[]): string | null {
  const resolutions = cards.flatMap(({ source_resolution }) =>
    source_resolution ? [source_resolution] : [],
  );
  return resolutions.sort((a, b) => resolutionDate(b) - resolutionDate(a))[0] ?? null;
}

export const RNE_LIBRARY: readonly LibraryNorm[] = norms.map(([code, title, group, issuer]) => {
  // The seed already includes the additional, health, education and communal cards.
  const cards = RNE_CARDS.filter((card) => card.norm_code === code);
  const verifiedCount = cards.filter(isVerifiedSource).length;
  const isRne = group !== "Complementaria";
  return {
    code,
    title,
    group,
    issuer,
    isRne,
    cardCount: cards.length,
    latestResolution: latestResolution(cards),
    verifiedCount,
    pendingCount: cards.length - verifiedCount,
    officialLinks: [...(code === "A.020" ? [vivienda] : []), ...(isRne ? rneLinks : []), elPeruano],
  };
});

export function getLibraryNorm(code: string | null): LibraryNorm | undefined {
  return RNE_LIBRARY.find((norm) => norm.code === code);
}

export const LIBRARY_PATH = "/normativa?vista=biblioteca";
