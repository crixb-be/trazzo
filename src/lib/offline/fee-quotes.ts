import {
  calculateFeeQuote,
  formatQuoteCode,
  type FeeQuoteInput,
  type Milestone,
  type PaymentInstallment,
  type PaymentPreset,
} from "@/lib/calculators/fees";
import { createLocalUuid, db, nextUpdatedAt, type ContractTerms, type FeeQuote } from "./db";
import { scheduleSync } from "./sync";

export interface FeeQuoteDraft {
  documentType: "propuesta" | "cotizacion";
  projectName: string;
  clientName: string;
  clientId?: string;
  clientDocument: string;
  location: string;
  signerName: string;
  signerDocument: string;
  input: FeeQuoteInput;
  deliverables: string[];
  schedule: Milestone[];
  payment: { presetId: PaymentPreset["id"]; installments: PaymentInstallment[] };
  conditions: string[];
  contract?: ContractTerms;
}

export async function nextQuoteCode(date = new Date()): Promise<string> {
  const year = date.getFullYear();
  const prefix = "COT-" + year + "-";
  const quotes = db ? await db.fee_quotes.toArray() : [];
  const maxSequence = quotes.reduce((max, quote) => {
    if (!quote.code.startsWith(prefix)) return max;
    const sequence = Number(quote.code.slice(prefix.length));
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
  }, 0);
  return formatQuoteCode(year, maxSequence + 1);
}

export async function saveFeeQuote(
  draft: FeeQuoteDraft,
  options: { id?: string; code?: string; createdAt?: string; projectId?: string } = {},
): Promise<FeeQuote> {
  if (!db) throw new Error("La base local no está disponible.");
  const localDb = db;
  const result = calculateFeeQuote(draft.input);
  const tables = [localDb.fee_quotes, localDb.outbox];
  const projectId = options.projectId;
  const quote = await localDb.transaction(
    "rw",
    projectId ? [...tables, localDb.projects, localDb.project_links] : tables,
    async () => {
      const existing = options.id ? await localDb.fee_quotes.get(options.id) : undefined;
      const now = nextUpdatedAt(existing?.updatedAt);
      const contract = draft.contract ?? existing?.contract;
      const row: FeeQuote = {
        ...draft,
        ...(contract ? { contract } : {}),
        id: options.id ?? createLocalUuid(),
        code: options.code ?? existing?.code ?? (await nextQuoteCode()),
        createdAt: options.createdAt ?? existing?.createdAt ?? now,
        updatedAt: now,
        totals: { subtotal: result.subtotal, taxAmount: result.taxAmount, total: result.total },
        syncState: "pending",
      };
      await localDb.fee_quotes.put(row);
      if (projectId && (await localDb.projects.get(projectId))) {
        await localDb.project_links.put({ quoteId: row.id, projectId });
      }
      await localDb.outbox.add({ table: "fee_quotes", op: "upsert", payload: row, createdAt: now });
      return row;
    },
  );
  scheduleSync();
  return quote;
}

export async function saveFeeQuoteContract(
  version: Pick<FeeQuote, "id" | "updatedAt">,
  contract: ContractTerms,
): Promise<FeeQuote> {
  if (!db) throw new Error("La base local no está disponible.");
  const localDb = db;
  const saved = await localDb.transaction("rw", [localDb.fee_quotes, localDb.outbox], async () => {
    const quote = await localDb.fee_quotes.get(version.id);
    if (!quote || quote.updatedAt !== version.updatedAt) {
      throw new Error("La cotización cambió. Vuelve a intentar con la versión actualizada.");
    }
    const updatedAt = nextUpdatedAt(quote.updatedAt);
    const row: FeeQuote = { ...quote, contract, updatedAt, syncState: "pending" };
    await localDb.fee_quotes.put(row);
    await localDb.outbox.add({
      table: "fee_quotes",
      op: "upsert",
      payload: row,
      createdAt: updatedAt,
    });
    return row;
  });
  scheduleSync();
  return saved;
}

export async function duplicateFeeQuote(id: string): Promise<FeeQuote> {
  if (!db) throw new Error("La base local no está disponible.");
  const localDb = db;
  return localDb.transaction("rw", [localDb.fee_quotes, localDb.outbox], async () => {
    const original = await localDb.fee_quotes.get(id);
    if (!original) throw new Error("No se encontró la cotización.");
    return saveFeeQuote(
      {
        ...original,
        documentType: original.documentType ?? "propuesta",
        clientDocument: original.clientDocument ?? "",
        signerName: original.signerName ?? "",
        signerDocument: original.signerDocument ?? "",
        projectName: original.projectName + " (copia)",
        contract: original.contract && { ...original.contract, generatedAt: undefined },
      },
      { createdAt: new Date().toISOString() },
    );
  });
}

export async function deleteFeeQuote(id: string): Promise<void> {
  if (!db) throw new Error("La base local no está disponible.");
  const localDb = db;
  await localDb.transaction("rw", [localDb.fee_quotes, localDb.outbox], async () => {
    const quote = await localDb.fee_quotes.get(id);
    if (!quote) return;
    await localDb.fee_quotes.delete(id);
    await localDb.outbox.add({
      table: "fee_quotes",
      op: "delete",
      payload: { id },
      createdAt: nextUpdatedAt(quote.updatedAt),
    });
  });
  scheduleSync();
}
