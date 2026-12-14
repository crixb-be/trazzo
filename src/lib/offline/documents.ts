import { createLocalUuid, db, type LocalDocument } from "./db";

export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
const DOCUMENT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

type DocumentFilter = Pick<LocalDocument, "scope" | "projectId" | "normCode">;
type DocumentOptions = (
  { scope: "library"; projectId?: never } | { scope: "project"; projectId: string }
) &
  Pick<LocalDocument, "normCode"> & { tags?: string[] };

function documentsTable() {
  if (!db) throw new Error("El almacenamiento local no está disponible.");
  return db.documents;
}

function documentName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Escribe un nombre para el documento.");
  return trimmed;
}

export async function addDocument(file: File, options: DocumentOptions): Promise<LocalDocument> {
  if (!DOCUMENT_TYPES.has(file.type)) {
    throw new Error("Elige un PDF o una imagen en formato JPG, PNG o WebP.");
  }
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error("El archivo debe pesar como máximo 25 MB.");
  if (!file.size) throw new Error("El archivo está vacío.");
  if (options.scope === "project" && !options.projectId.trim()) {
    throw new Error("Selecciona un proyecto para guardar el documento.");
  }

  const document: LocalDocument = {
    ...options,
    id: createLocalUuid(),
    name: documentName(file.name),
    mime: file.type,
    size: file.size,
    blob: file.slice(0, file.size, file.type),
    tags: options.tags ?? [],
    createdAt: new Date().toISOString(),
  };
  const local = db;
  if (!local) throw new Error("El almacenamiento local no está disponible.");
  let saved = true;
  try {
    if (options.scope === "project") {
      saved = await local.transaction("rw", [local.projects, local.documents], async () => {
        if (!(await local.projects.get(options.projectId))) return false;
        await local.documents.add(document);
        return true;
      });
    } else {
      await local.documents.add(document);
    }
  } catch (error) {
    if (error instanceof Error && error.name === "QuotaExceededError") {
      throw new Error("No hay espacio suficiente en este dispositivo para guardar el archivo.");
    }
    throw new Error("No se pudo guardar el documento en este dispositivo.");
  }
  if (!saved) throw new Error("El proyecto ya no está disponible.");
  return document;
}

export async function listDocuments({
  scope,
  projectId,
  normCode,
}: DocumentFilter): Promise<LocalDocument[]> {
  const { index, value } =
    projectId !== undefined
      ? { index: "projectId", value: projectId }
      : normCode !== undefined
        ? { index: "normCode", value: normCode }
        : { index: "scope", value: scope };
  const rows = await documentsTable()
    .where(index)
    .equals(value)
    .and(
      (row) =>
        !row.trashedAt && row.scope === scope && (normCode === undefined || row.normCode === normCode),
    )
    .toArray();
  return rows.sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name, "es-PE"),
  );
}

export async function renameDocument(id: string, name: string): Promise<void> {
  if (!(await documentsTable().update(id, { name: documentName(name) }))) {
    throw new Error("El documento ya no está disponible.");
  }
}

export async function deleteDocument(id: string): Promise<void> {
  await documentsTable().delete(id);
}

/** Call from the click handler with a document already loaded from IndexedDB. */
export function openDocument({ blob }: Pick<LocalDocument, "blob">): void {
  const tab = window.open("", "_blank");
  if (!tab) throw new Error("Permite las ventanas emergentes para abrir el documento.");
  tab.opener = null;
  const url = URL.createObjectURL(blob);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  tab.location.replace(url);
}

const fileSize = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });

export function formatDocumentSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  return bytes < 1024 * 1024
    ? fileSize.format(bytes / 1024) + " KB"
    : fileSize.format(bytes / (1024 * 1024)) + " MB";
}

export async function estimateDocumentStorage(): Promise<StorageEstimate | undefined> {
  try {
    return await globalThis.navigator?.storage?.estimate?.();
  } catch {
    return undefined;
  }
}
