import {
  Accessibility,
  BookOpen,
  Calculator,
  Car,
  FolderOpen,
  Network,
  Footprints,
  Ruler,
  ShieldCheck,
  ShowerHead,
  type AppIcon,
} from "@/components/ui/icons";
import type { UsageProfile } from "@/lib/ui/display";
import { DISCIPLINE_FAMILY, familyOf, type Family } from "@/lib/ui/families";

export const HOME_SHORTCUTS = [
  {
    href: "/calculadoras",
    title: "Calculadoras técnicas",
    detail: "Cálculos de diseño y obra",
    icon: Calculator,
    family: "pizarra",
  },
  {
    href: "/metrados",
    title: "Proyectos de obra",
    detail: "Partidas y compras",
    icon: FolderOpen,
    family: "terracota",
  },
  {
    href: "/normativa",
    title: "Normativa RNE",
    detail: "Fichas por disciplina",
    icon: BookOpen,
    family: "arena",
  },
  {
    href: "/normativa?tab=medidas",
    title: "Medidas de bolsillo",
    detail: "Mobiliario y ambientes",
    icon: Ruler,
    family: "salvia",
  },
] as const satisfies readonly {
  href: string;
  title: string;
  detail: string;
  icon: AppIcon;
  family: Family;
}[];

const STUDENT_SHORTCUTS = [
  HOME_SHORTCUTS[2],
  HOME_SHORTCUTS[0],
  {
    href: "/matriz",
    title: "Matriz de relaciones",
    detail: "Programa arquitectónico",
    icon: Network,
    family: "terracota",
  },
  HOME_SHORTCUTS[3],
] as const;

export function homeShortcuts(profile: UsageProfile) {
  return profile === "estudiante" ? STUDENT_SHORTCUTS : HOME_SHORTCUTS;
}

const DISCIPLINE_ICONS: Record<string, AppIcon> = {
  Accesibilidad: Accessibility,
  Circulación: Footprints,
  Seguridad: ShieldCheck,
  Sanitarias: ShowerHead,
  Estacionamientos: Car,
};

export function disciplineVisual(name: string): { icon: AppIcon; family: Family } {
  return {
    icon: DISCIPLINE_ICONS[name] ?? BookOpen,
    family: familyOf(DISCIPLINE_FAMILY, name),
  };
}
