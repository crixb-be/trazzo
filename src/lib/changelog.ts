import { APP_INFO } from "./app-info";

export const APP_VERSION = APP_INFO.version;

export type ChangeKind = "nuevo" | "mejora" | "correccion";

export interface ChangelogEntry {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  summary: string;
  highlights: readonly string[];
  changes: readonly { kind: ChangeKind; text: string }[];
}

export const CHANGE_KIND_LABELS: Record<ChangeKind, string> = {
  nuevo: "Nuevo",
  mejora: "Mejora",
  correccion: "Corrección",
};

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    version: "1.2.0",
    date: "2026-12-11",
    title: "Instalaciones, dosificación y pedido de obra",
    summary: "Dimensiona instalaciones y reúne los materiales de tu obra en un solo pedido.",
    highlights: [
      "Calcula cisternas, diámetros de tubería y cargas eléctricas.",
      "Dosifica concreto y mortero, y calcula ladrillos y varillas.",
      "Copia o comparte la lista de pedido con el proveedor o el maestro de obra.",
      "Retoma tus cálculos guardados en el dispositivo cuando estés sin señal.",
      "Envía el pedido de Dosificación a Metrados y exporta la hoja de metrados a Excel.",
    ],
    changes: [
      {
        kind: "nuevo",
        text: "Instalaciones sanitarias (IS.010). Calcula la dotación, la cisterna y el tanque elevado con medidas sugeridas. Usa el método de Hunter para obtener el diámetro de tubería.",
      },
      {
        kind: "nuevo",
        text: "Instalaciones eléctricas (EM.010). Arma el cuadro de cargas, calcula la máxima demanda y elige el interruptor y el conductor con verificación de caída de tensión.",
      },
      {
        kind: "nuevo",
        text: "Dosificación y materiales en obra. Calcula concreto f’c de 140 a 280 kg/cm², mortero y tarrajeo en proporciones 1:4 o 1:5, y muros de ladrillo King Kong, pandereta o caravista en soga, cabeza o canto. Calcula también las varillas de acero corrugado de 9 m según el despiece.",
      },
      {
        kind: "nuevo",
        text: "La Lista de pedido de obra suma las partidas y te permite copiar o compartir el pedido con el proveedor o el maestro de obra.",
      },
      {
        kind: "nuevo",
        text: "Envía las partidas de la Lista de pedido de Dosificación a un proyecto de Metrados, con el desperdicio incluido y sin duplicar envíos.",
      },
      {
        kind: "nuevo",
        text: "Exporta Metrados a Excel (.xlsx). La hoja sigue el formato peruano (N.º de veces, largo, ancho, alto, parcial y total) con fórmulas reales, y se descarga o se comparte sin conexión. El Excel de presupuesto ahora se llama «Presupuesto Excel».",
      },
      {
        kind: "mejora",
        text: "«Materiales» ahora se llama «Acabados y presupuesto». Calcula contrapiso, cerámico, porcelanato, pintura y losa aligerada, agrega precios y envía las partidas a Metrados.",
      },
      {
        kind: "mejora",
        text: "Los cálculos de instalaciones y dosificación se guardan en el dispositivo para que puedas retomarlos sin señal.",
      },
      {
        kind: "nuevo",
        text: "Cuando haya una nueva versión, encontrarás el botón «Actualizar ahora» en el aviso. El historial de novedades está en Cuenta.",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-12-04",
    title: "Nueva identidad y herramientas de estudio",
    summary: "TRAZZO estrena la identidad Plano y suma herramientas para el estudio y la obra.",
    highlights: [
      "Explora la nueva barra flotante en Android y iOS.",
      "Prepara presupuestos y contratos de locación de servicios en PDF.",
      "Consulta más fichas del RNE y filtra por sector.",
      "Organiza expedientes, clientes y anotaciones de obra.",
    ],
    changes: [
      {
        kind: "nuevo",
        text: "Nueva identidad visual «Plano», con barra inferior flotante de cristal en la app de Android y iOS.",
      },
      {
        kind: "nuevo",
        text: "Genera contratos de locación de servicios en PDF y arma presupuestos con análisis de precios unitarios.",
      },
      {
        kind: "nuevo",
        text: "Organiza el expediente de cada proyecto y lleva una agenda de clientes.",
      },
      { kind: "nuevo", text: "Evalúa la relación entre ambientes con una matriz ponderada." },
      {
        kind: "mejora",
        text: "La biblioteca del RNE se amplía con fichas de Salud (NTS 113), Servicios Comunales (A.090) y Educación (A.040 y MINEDU), con filtros por sector.",
      },
      {
        kind: "mejora",
        text: "Exporta la Bitácora de obra en PDF y registra tus anotaciones con un dictado por voz mejorado.",
      },
      {
        kind: "mejora",
        text: "Los datos de cada cuenta se guardan por separado en el dispositivo. Puedes elegir el tema claro u oscuro desde Cuenta › Pantalla.",
      },
      {
        kind: "correccion",
        text: "Ajustes de diseño para que las pantallas se vean mejor en el celular.",
      },
    ],
  },
  {
    version: "0.1.0",
    date: "2026-11-14",
    title: "Primera versión",
    summary: "Las primeras fichas y herramientas de TRAZZO para diseñar, calcular y cotizar.",
    highlights: [
      "Busca fichas del RNE y consulta medidas de bolsillo.",
      "Resuelve cálculos normativos y prepara metrados con recetas de obra.",
      "Cotiza honorarios y comparte resultados como imagen o PDF.",
      "Instala TRAZZO en tu pantalla de inicio y úsala sin señal.",
    ],
    changes: [
      {
        kind: "nuevo",
        text: "Fichas del RNE con buscador y medidas de bolsillo para consultas rápidas.",
      },
      {
        kind: "nuevo",
        text: "Calculadoras normativas de escaleras, rampas, evacuación, aforo, dotación de agua y pozos de luz.",
      },
      {
        kind: "nuevo",
        text: "Metrados con recetas y lista de compras, y cotizador de honorarios con propuesta en PDF.",
      },
      {
        kind: "nuevo",
        text: "Asistente con citas a la norma y respuestas para consultas sin conexión.",
      },
      {
        kind: "nuevo",
        text: "Comparte resultados como imagen o PDF. Instala TRAZZO en tu pantalla de inicio para usarla sin conexión.",
      },
    ],
  },
];

export function parseVersion(version: string): [number, number, number] | null {
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(version);
  if (!match || match[0] !== version) return null;
  const parts: [number, number, number] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return parts.every(Number.isSafeInteger) ? parts : null;
}

export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return left ? 1 : right ? -1 : 0;

  for (const index of [0, 1, 2] as const) {
    if (left[index] !== right[index]) return left[index] > right[index] ? 1 : -1;
  }
  return 0;
}

export function formatVersion(version: string): string {
  return version.startsWith("v") ? version : "v" + version;
}

const releaseDateFormat = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatReleaseDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return releaseDateFormat.format(new Date(year, month - 1, day));
}

export function getRelease(version: string): ChangelogEntry | undefined {
  return CHANGELOG.find((entry) => compareVersions(entry.version, version) === 0);
}

export function releasesSince(lastSeen: string | null, current = APP_VERSION): ChangelogEntry[] {
  return CHANGELOG.filter(
    ({ version }) =>
      compareVersions(version, current) <= 0 &&
      (lastSeen === null || compareVersions(version, lastSeen) > 0),
  );
}
