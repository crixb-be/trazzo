"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button, EmptyState, Select } from "@/components/ui";
import { confirmDialog, toast } from "@/components/ui/Feedback";
import { FileText, FileUp } from "@/components/ui/icons";
import { DocumentRenameDialog } from "@/components/ui/DocumentRenameDialog";
import { LIBRARY_PATH, RNE_LIBRARY } from "@/lib/normativa/library";
import type { LocalDocument } from "@/lib/offline/db";
import {
  addDocument,
  deleteDocument,
  formatDocumentSize,
  openDocument,
} from "@/lib/offline/documents";
import { useLibraryDocuments } from "@/lib/offline/hooks";
import { NormativaLink } from "./NormativaLink";

const normOptions = [
  { value: "", label: "Sin norma" },
  ...RNE_LIBRARY.map(({ code, title }) => ({ value: code, label: code + " · " + title })),
];

export function LibraryDocuments({
  normCode,
  focusSection,
  documentId,
}: {
  normCode?: string;
  focusSection: boolean;
  documentId: string | null;
}) {
  const documents = useLibraryDocuments(normCode);
  const [tag, setTag] = useState(normCode ?? "");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LocalDocument | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusedDocument = useRef<HTMLLIElement>(null);
  const targetFound = Boolean(documentId && documents?.rows.some(({ id }) => id === documentId));

  useEffect(() => {
    if (!focusSection && !documentId) return;
    const frame = requestAnimationFrame(() => {
      const target = focusedDocument.current ?? heading.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusSection, documentId, targetFound]);

  async function addFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAdding(true);
    try {
      await addDocument(file, { scope: "library", normCode: tag || undefined });
      toast("Documento guardado en este dispositivo.", "ok");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo guardar el documento.", "error");
    } finally {
      setAdding(false);
    }
  }

  async function remove(doc: LocalDocument) {
    const confirmed = await confirmDialog({
      title: "Eliminar documento",
      message: "¿Eliminar «" + doc.name + "» de este dispositivo?",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await deleteDocument(doc.id);
      toast("Documento eliminado.", "ok");
    } catch {
      toast("No se pudo eliminar el documento.", "error");
    }
  }

  return (
    <section className="norm-documents" aria-labelledby="norm-documents-title">
      <div className="norm-documents-header">
        <div>
          <h2 id="norm-documents-title" ref={heading} tabIndex={-1}>
            Mis documentos
          </h2>
          <p className="muted small">Solo en este dispositivo · no se sincroniza</p>
        </div>
        {normCode && (
          <NormativaLink
            className="btn btn-sm"
            href={LIBRARY_PATH + "&documentos=1"}
            scroll={false}
          >
            Ver todos los documentos
          </NormativaLink>
        )}
      </div>
      {normCode && (
        <p className="small">
          Documentos de <strong className="mono">{normCode}</strong>
        </p>
      )}
      {!documents ? (
        <p className="muted small" role="status">
          Cargando documentos…
        </p>
      ) : documents.unavailable ? (
        <p className="muted small" role="alert">
          No se pudieron leer los documentos de este dispositivo.
        </p>
      ) : (
        <>
          <div className="norm-documents-upload">
            {!normCode && (
              <Select
                label="Norma (opcional)"
                options={normOptions}
                value={tag}
                onChange={(event) => setTag(event.target.value)}
              />
            )}
            <input ref={picker} type="file" accept=".pdf,image/*" hidden onChange={addFile} />
            <Button type="button" disabled={adding} onClick={() => picker.current?.click()}>
              <FileUp size={17} aria-hidden="true" /> {adding ? "Guardando…" : "Agregar PDF"}
            </Button>
          </div>
          {documentId && !targetFound && (
            <p className="muted small" role="status">
              Este documento ya no está disponible.
            </p>
          )}
          {documents.rows.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Aún no tienes documentos aquí"
              description="Guarda aquí los PDF de normas, ordenanzas o certificados de parámetros para consultarlos sin señal."
            />
          ) : (
            <ul className="norm-document-list">
              {documents.rows.map((doc) => (
                <li
                  key={doc.id}
                  ref={doc.id === documentId ? focusedDocument : undefined}
                  tabIndex={doc.id === documentId ? -1 : undefined}
                  className={doc.id === documentId ? "norm-library-focused" : undefined}
                >
                  <div className="norm-document-name">
                    <strong>{doc.name}</strong>
                    <span className="muted small">
                      {formatDocumentSize(doc.size)}
                      {doc.normCode && (
                        <>
                          {" "}
                          · <span className="mono">{doc.normCode}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="norm-library-actions">
                    <Button
                      type="button"
                      size="sm"
                      aria-label={"Abrir " + doc.name}
                      onClick={() => {
                        try {
                          openDocument(doc);
                        } catch (error) {
                          toast(
                            error instanceof Error
                              ? error.message
                              : "No se pudo abrir el documento.",
                            "error",
                          );
                        }
                      }}
                    >
                      Abrir
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      aria-label={"Renombrar " + doc.name}
                      onClick={() => setEditing(doc)}
                    >
                      Renombrar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      aria-label={"Eliminar " + doc.name}
                      onClick={() => void remove(doc)}
                    >
                      Eliminar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {editing && <DocumentRenameDialog document={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
