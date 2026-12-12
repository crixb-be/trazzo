import { FIELD_EXTRA_TOOLS } from "@/lib/calculators/field-extra";
import { A090_CODE } from "@/data/norms/a090";
import { NTS113_CODE } from "@/data/norms/nts113";
import { MEASURES } from "@/data/medidas";
import type { RneCard } from "@/data/seed-rne";
import type { Client, Project, FeeQuote, LocalDocument } from "@/lib/offline/db";
import { LIBRARY_PATH, RNE_LIBRARY } from "@/lib/normativa/library";
import { normalize } from "./normalize";
import { searchCardsScored } from "./search";
export interface SearchEntry {
  id: string;
  title: string;
  kind: string;
  href: string;
  terms: string;
}
export const TOOL_CATALOG = [
  ["escaleras", "Escaleras"],
  ["rampas", "Rampas"],
  ["agua", "Dotación de agua"],
  [
    "instalaciones",
    "Instalaciones sanitarias y eléctricas · IS.010 / EM.010",
    "hunter unidades gasto cisterna tanque elevado tubería diámetro máxima demanda cuadro de cargas alimentador interruptor termomagnético itm conductor calibre caída de tensión terma cocina electrobomba",
  ],
  [
    "sismico",
    "Sismorresistente · E.030",
    "cortante basal fuerza sísmica factor de zona suelo periodo tp tl amplificación sísmica coeficiente de reducción r0 ia ip categoría uso e030",
  ],
  ["pozos", "Pozos de luz"],
  ["evacuacion", "Evacuación"],
  [
    "materiales",
    "Acabados y presupuesto",
    "contrapiso cerámico porcelanato pintura losa aligerada ladrillo de techo pegamento precios presupuesto enviar a metrado",
  ],
  [
    "dosificacion",
    "Dosificación y materiales en obra",
    "concreto f'c bolsas cemento arena gruesa arena fina piedra chancada agua mortero tarrajeo asentado ladrillo king kong pandereta caravista aparejo soga cabeza canto junta acero corrugado varillas fierro peso pedido de obra lista proveedor desperdicio merma",
  ],
  ["utilidades", "Utilidades conversor unidades pendientes área terreno escala pulgadas"],
  ["cabida", "Cabida de terreno"],
  ["aforo", "Aforo por uso"],
  ["sanitarios", "Aparatos sanitarios"],
  ["luz", "Iluminación y ventilación natural"],
  ["parking", "Estacionamientos accesibles"],
  [
    "salud-nts113",
    `Salud · ${NTS113_CODE}`,
    "salud minsa posta centro de salud consultorio corredor puerta altura parto urgencias",
  ],
  [
    "comunales-a090",
    `Servicios Comunales · ${A090_CODE}`,
    "servicios comunales municipalidad biblioteca comisaría aforo baños aparatos sanitarios",
  ],
  [
    "educacion",
    "Educación · A.040 / MINEDU",
    "educación colegio escuela aula iiee minedu biblioteca sum losa laboratorio taller ept baños inicial primaria secundaria superior",
  ],
  ...FIELD_EXTRA_TOOLS.map(({ id, label }) => [id, label] as const),
] as const;
type SearchDocument = Pick<LocalDocument, "id" | "name"> &
  Partial<Pick<LocalDocument, "scope" | "projectId">>;

export function searchCatalog(
  query: string,
  cards: RneCard[],
  projects: Project[],
  quotes: FeeQuote[],
  documents: readonly SearchDocument[] = [],
  clients: readonly Pick<Client, "id" | "name" | "document">[] = [],
): SearchEntry[] {
  if (!query.trim()) return [];
  const projectsById = new Map(projects.map((project) => [project.id, project]));
  const entries: SearchEntry[] = [
    ...cards.map((c) => ({
      id: "f:" + c.slug,
      title: c.title,
      kind: c.norm_code,
      href: "/normativa/" + c.slug,
      terms: [c.article, c.summary, ...c.keywords].join(" "),
    })),
    ...RNE_LIBRARY.map(({ code, title, issuer, group }) => ({
      id: "n:" + code,
      title: code + " · " + title,
      kind: "Biblioteca",
      href: LIBRARY_PATH + "&norm=" + encodeURIComponent(code),
      terms: [issuer, group, code.replace(".", "")].join(" "),
    })),
    ...documents.flatMap(({ id, name, scope, projectId }): SearchEntry[] => {
      if (scope === "project") {
        const project = projectId && projectsById.get(projectId);
        if (!project) return [];
        return [
          {
            id: "d:" + id,
            title: name,
            kind: "Documento de proyecto · " + project.name,
            href:
              "/metrados?project=" +
              encodeURIComponent(project.id) +
              "&tab=expediente&documento=" +
              encodeURIComponent(id),
            terms: "",
          },
        ];
      }
      return [
        {
          id: "d:" + id,
          title: name,
          kind: "Documento local",
          href: LIBRARY_PATH + "&documento=" + encodeURIComponent(id),
          terms: "",
        },
      ];
    }),
    ...MEASURES.map((m) => ({
      id: "m:" + m.id,
      title: m.title,
      kind: "Medidas de bolsillo",
      href: "/normativa?tab=medidas&q=" + encodeURIComponent(m.title),
      terms: [m.category, m.note, m.norm_code, m.article].join(" "),
    })),
    ...TOOL_CATALOG.map(([id, title, terms]) => ({
      id: "c:" + id,
      title,
      kind: "Calculadora",
      href: "/calculadoras?tab=" + id,
      terms: terms ? `herramienta ${terms}` : "herramienta",
    })),
    {
      id: "matriz",
      title: "Matriz de relaciones",
      kind: "Estudio",
      href: "/matriz",
      terms: "programación arquitectónica ambientes",
    },
    {
      id: "bitacora",
      title: "Bitácora de obra",
      kind: "Herramienta",
      href: "/bitacora",
      terms: "bitacora visita obra acta hallazgos residente supervisor",
    },
    {
      id: "proyectos",
      title: "Proyectos de obra",
      kind: "Herramienta",
      href: "/metrados",
      terms: "metrados presupuesto expediente partidas",
    },
    {
      id: "honorarios",
      title: "Honorarios y propuestas",
      kind: "Estudio",
      href: "/honorarios",
      terms: "cotización servicios profesionales",
    },
    ...projects.map((p) => ({
      id: "p:" + p.id,
      title: p.name,
      kind: "Proyecto",
      href: "/metrados?project=" + encodeURIComponent(p.id),
      terms: [p.location, p.typology, p.client].join(" "),
    })),
    ...clients.map((client) => ({
      id: "cliente:" + client.id,
      title: client.name,
      kind: "Cliente",
      href:
        "/estudio?cliente=" +
        encodeURIComponent([client.name, client.document].filter(Boolean).join(" ")) +
        "#clientes",
      terms: client.document,
    })),
    ...quotes.map((q) => ({
      id: "q:" + q.id,
      title: q.code + " · " + q.projectName,
      kind: "Cotización",
      href: "/honorarios?quote=" + encodeURIComponent(q.id),
      terms: q.clientName + " " + q.location,
    })),
  ];
  const normalizedQuery = normalize(query);
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const cardScores = new Map(
    searchCardsScored(cards, query).map((r) => ["f:" + r.card.slug, r.score]),
  );
  return entries
    .map((e) => {
      const title = normalize(e.title),
        all = normalize(e.title + " " + e.kind + " " + e.terms);
      const direct = terms.every((t) => all.includes(t));
      const code = e.id.startsWith("n:") ? normalize(e.id.slice(2)) : "";
      const exactCode =
        code && (code === normalizedQuery || code.replace(".", "") === normalizedQuery);
      return {
        e,
        score: exactCode
          ? 150
          : direct
            ? 100 + (title.includes(normalizedQuery) ? 30 : 0)
            : (cardScores.get(e.id) ?? 0),
      };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title))
    .slice(0, 12)
    .map((r) => r.e);
}
