import { expect, it } from "vitest";
import articles from "@/data/rne/a130-articles.json";
import { searchA130 } from "./a130-index";

it("busca un número de artículo exacto", () => {
  expect(searchA130(articles, " 22 ").map(({ article }) => article)).toEqual([22]);
  expect(searchA130(articles, "999")).toEqual([]);
});

it("busca texto sin depender de tildes ni mayúsculas", () => {
  const results = searchA130(articles, "EVACUACIÓN");
  expect(results).toContainEqual(expect.objectContaining({ article: 22 }));
  expect(results).toEqual(searchA130(articles, "evacuacion"));
});

it("devuelve todos los artículos si la búsqueda está vacía", () => {
  expect(searchA130(articles, " ")).toEqual(articles);
});
