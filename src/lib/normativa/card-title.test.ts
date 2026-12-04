import { describe, expect, it } from "vitest";
import { displayCardTitle } from "./card-title";

describe("displayCardTitle", () => {
  it.each([
    [
      "Educación: objeto, alcance e independencia de uso",
      "Educación",
      "Objeto, alcance e independencia de uso",
    ],
    ["Servicios comunales: alcance y tipos", "Servicios Comunales", "Alcance y tipos"],
    ["EDUCACION: área mínima: aula", "Educación", "Área mínima: aula"],
    ["Accesibilidad en Educación: aulas", "Educación", "Accesibilidad en Educación: aulas"],
    ["Educación (criterios): aulas", "Educación", "Educación (criterios): aulas"],
    ["Ancho libre de puertas", "Educación", "Ancho libre de puertas"],
  ])("formats %s", (title, category, expected) => {
    expect(displayCardTitle(title, category)).toBe(expected);
  });
});
