import type { MaterialMode } from "./rendimientos";
export const PARTIDAS: { id: MaterialMode; name: string; chapter: string }[] = [
  { id: "muro", name: "Muro de ladrillo", chapter: "Albañilería" },
  { id: "tarrajeo", name: "Tarrajeo", chapter: "Revestimientos" },
  { id: "contrapiso", name: "Contrapiso", chapter: "Pisos" },
  { id: "losa", name: "Losa aligerada", chapter: "Estructuras" },
  { id: "concreto", name: "Concreto por resistencia", chapter: "Estructuras" },
  { id: "pintura", name: "Pintura", chapter: "Acabados" },
  { id: "ceramico", name: "Cerámico", chapter: "Acabados" },
  { id: "porcelanato", name: "Porcelanato", chapter: "Acabados" },
  { id: "acero", name: "Acero de refuerzo", chapter: "Estructuras" },
];
