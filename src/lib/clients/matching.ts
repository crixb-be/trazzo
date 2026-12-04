import type { Client } from "@/lib/offline/db";
import { normalize } from "@/lib/search/normalize";

export function sameClientName(left: string, right: string): boolean {
  return left.trim().localeCompare(right.trim(), "es-PE", { sensitivity: "base" }) === 0;
}

export function clientsMatching<T extends Pick<Client, "name" | "document">>(
  clients: readonly T[],
  query: string,
): T[] {
  const terms = normalize(query).split(" ").filter(Boolean);
  return clients.filter(({ name, document }) => {
    const text = normalize(name + " " + document);
    return terms.every((term) => text.includes(term));
  });
}
