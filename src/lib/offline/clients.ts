import { sameClientName } from "@/lib/clients/matching";
import { clientFieldsSchema, type ClientFields } from "./client-schema";
import { createLocalUuid, db, nextUpdatedAt, type Client } from "./db";
import { enqueue } from "./repositories";
import { scheduleSync } from "./sync";

export const EMPTY_CLIENT: ClientFields = {
  name: "",
  document: "",
  email: "",
  phone: "",
  address: "",
  notes: "",
};

export async function saveClient(
  input: ClientFields & { id?: string },
  { reuseByName = false } = {},
): Promise<Client> {
  const local = db;
  if (!local) throw new Error("La base local no est? disponible.");
  const fields = clientFieldsSchema.parse(input);
  const client = await local.transaction("rw", [local.clients, local.outbox], async () => {
    const previous = input.id ? await local.clients.get(input.id) : undefined;
    if (input.id && !previous) throw new Error("El cliente ya no est? disponible.");
    if (reuseByName && !input.id) {
      const existing = await local.clients
        .filter((row) => sameClientName(row.name, fields.name))
        .first();
      if (existing) return existing;
    }
    const updatedAt = nextUpdatedAt(previous?.updatedAt);
    const row: Client = {
      ...fields,
      id: previous?.id ?? createLocalUuid(),
      createdAt: previous?.createdAt ?? updatedAt,
      updatedAt,
      syncState: "pending",
    };
    await local.clients.put(row);
    await enqueue("clients", "upsert", row, updatedAt);
    return row;
  });
  scheduleSync();
  return client;
}

export async function deleteClient(id: string): Promise<void> {
  const local = db;
  if (!local) throw new Error("La base local no est? disponible.");
  await local.transaction("rw", [local.clients, local.outbox], async () => {
    const previous = await local.clients.get(id);
    if (!previous) return;
    await local.clients.delete(id);
    await enqueue("clients", "delete", { id }, nextUpdatedAt(previous.updatedAt));
  });
  scheduleSync();
}

export async function findQuoteClient(quote: {
  clientId?: string;
  clientName: string;
  clientDocument?: string;
}) {
  const local = db;
  if (!local) return undefined;
  if (quote.clientId) return local.clients.get(quote.clientId);
  if (!quote.clientName.trim()) return undefined;
  const matches = await local.clients
    .filter((client) => sameClientName(client.name, quote.clientName))
    .toArray();
  const document = quote.clientDocument?.trim();
  if (document) {
    const exact = matches.find((client) => client.document === document);
    if (exact) return exact;
    if (matches[0]?.document) return undefined;
  }
  return matches.length === 1 ? matches[0] : undefined;
}
