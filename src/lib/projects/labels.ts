import type { ProjectStatus } from "@/lib/offline/db";

export const PROJECT_TYPOLOGIES = [
  { value: "vivienda", label: "Vivienda" },
  { value: "multifamiliar", label: "Multifamiliar" },
  { value: "comercio", label: "Comercio" },
  { value: "oficinas", label: "Oficinas" },
  { value: "educación", label: "Educación" },
];

export const PROJECT_STATUSES: Array<{ value: ProjectStatus; label: string }> = [
  { value: "activo", label: "Activo" },
  { value: "pausado", label: "Pausado" },
  { value: "cerrado", label: "Cerrado" },
];

function optionLabel(value: string, options: readonly { value: string; label: string }[]): string {
  const key = value.trim();
  return (
    options.find((option) => option.value === key)?.label ??
    key.charAt(0).toLocaleUpperCase("es") + key.slice(1)
  );
}

export function projectTypologyLabel(value: string): string {
  return optionLabel(value, PROJECT_TYPOLOGIES);
}

export function projectStatusLabel(value: string): string {
  return optionLabel(value, PROJECT_STATUSES);
}
