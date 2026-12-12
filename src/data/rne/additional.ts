import type { RneCard } from "../seed-rne";
const topics = [
  [
    "estructuras-cargas-e020",
    "Estructuras: cargas de diseño",
    "E.020",
    "Seguridad",
    "Identifica cargas permanentes y sobrecargas según uso. El predimensionamiento no sustituye el análisis estructural ni la revisión profesional.",
  ],
  [
    "estructuras-concreto-e060",
    "Estructuras: concreto armado",
    "E.060",
    "Seguridad",
    "Coordina especificación de resistencia, durabilidad, recubrimientos, refuerzo y control de calidad con el proyecto estructural y el diseño de mezcla.",
  ],
] as const;
export const ADDITIONAL_CARDS: RneCard[] = topics.map(
  ([slug, title, norm_code, category, body]) => ({
    slug,
    title,
    norm_code,
    category,
    article: "Artículo pendiente de contraste",
    keywords: [title, norm_code],
    min_value: null,
    unit: "",
    summary: body,
    body,
    legal_note:
      "Guía de revisión por verificar. Artículo, resolución y texto oficial pendientes; no usar como exigencia normativa comprobada.",
    edition: "Pendiente de contraste documental",
    svg_type: "reference",
    params: {},
    is_pro: false,
    verified_at: null,
    source_resolution: null,
  }),
);
