"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Button, Card, EmptyState } from "@/components/ui";
import { DocumentRenameDialog } from "@/components/ui/DocumentRenameDialog";
import { confirmDialog, toast } from "@/components/ui/Feedback";
import { Check, FileText, FileUp } from "@/components/ui/icons";
import type { LocalDocument } from "@/lib/offline/db";
import {
  addDocument,
  deleteDocument,
  formatDocumentSize,
  openDocument,
} from "@/lib/offline/documents";
import { useProjectDocuments } from "@/lib/offline/hooks";

const categories = ["Planos", "Licencia", "Partida registral", "Parámetros", "Contrato", "Otros"];
const dateFormat = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium" });

function CategoryChips({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly string[];
  value: string;
  onChange: (option: string) => void;
  label: string;
}) {
  return (
    <div className="project-document-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className="chip"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {value === option && <Check size={14} aria-hidden="true" />}
          {option}
        </button>
      ))}
    </div>
  );
}

export function ProjectDocuments({
  projectId,
  documentId,
}: {
  projectId: string;
  documentId: string | null;
}) {
  const documents = useProjectDocuments(projectId);
  const headingId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusedDocument = useRef<HTMLLIElement>(null);
  const [category, setCategory] = useState("Otros");
  const [filter, setFilter] = useState({ documentId, category: "Todos" });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LocalDocument | null>(null);

  const rows = documents?.rows ?? [];
  const tags = [...new Set(rows.flatMap((doc) => doc.tags))];
  const filterOptions = [
    "Todos",
    ...categories.filter((tag) => tags.includes(tag)),
    ...tags.filter((tag) => tag !== "Todos" && !categories.includes(tag)),
  ];
  const selectedFilter =
    filter.documentId === documentId && filterOptions.includes(filter.category)
      ? filter.category
      : "Todos";
  const visible = rows.filter(
    (doc) => selectedFilter === "Todos" || doc.tags.includes(selectedFilter),
  );
  const targetFound = visible.some(({ id }) => id === documentId);
  const loaded = documents !== undefined;

  useEffect(() => {
    if (!loaded || !documentId) return;
    const frame = requestAnimationFrame(() => {
      const target = focusedDocument.current ?? heading.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [loaded, documentId, targetFound]);

  async function addFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAdding(true);
    try {
      await addDocument(file, { scope: "project", projectId, tags: [category] });
      setFilter({ documentId, category: "Todos" });
      toast("Documento guardado en este dispositivo.", "ok");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo guardar el documento.", "error");
    } finally {
      setAdding(false);
    }
  }

  function open(doc: LocalDocument) {
    try {
      openDocument(doc);
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo abrir el documento.", "error");
    }
  }

  async function remove(doc: LocalDocument) {
    if (
      !(await confirmDialog({
        title: "Eliminar documento",
        message: `¿Eliminar «${doc.name}» de este dispositivo?`,
        confirmLabel: "Eliminar",
        danger: true,
      }))
    )
      return;
    try {
      await deleteDocument(doc.id);
      toast("Documento eliminado.", "ok");
    } catch {
      toast("No se pudo eliminar el documento.", "error");
    }
  }

  return (
    <Card className="project-expediente-card" aria-labelledby={headingId}>
      <div className="project-expediente-heading">
        <div>
          <h2 id={headingId} ref={heading} tabIndex={-1}>
            Documentos del proyecto
          </h2>
          <p className="muted small">Solo en este dispositivo · no se sincroniza</p>
        </div>
      </div>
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
          <div className="project-document-upload">
            <p className="small">Categoría del archivo</p>
            <CategoryChips
              options={categories}
              value={category}
              onChange={setCategory}
              label="Categoría del archivo"
            />
            <input ref={picker} type="file" accept=".pdf,image/*" hidden onChange={addFile} />
            <Button type="button" disabled={adding} onClick={() => picker.current?.click()}>
              <FileUp size={17} aria-hidden="true" /> {adding ? "Guardando…" : "Subir documento"}
            </Button>
          </div>
          {documentId && !rows.some(({ id }) => id === documentId) && (
            <p className="muted small" role="status">
              Este documento ya no está disponible.
            </p>
          )}
          {rows.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Aún no hay documentos"
              description="Sube planos, licencia, partida registral o el certificado de parámetros para tenerlos a mano en obra."
            />
          ) : (
            <>
              {filterOptions.length > 1 && (
                <CategoryChips
                  options={filterOptions}
                  value={selectedFilter}
                  onChange={(category) => setFilter({ documentId, category })}
                  label="Filtrar documentos por categoría"
                />
              )}
              <ul className="project-document-list">
                {visible.map((doc) => (
                  <li
                    key={doc.id}
                    ref={doc.id === documentId ? focusedDocument : undefined}
                    tabIndex={doc.id === documentId ? -1 : undefined}
                  >
                    <div className="project-document-name">
                      <strong>{doc.name}</strong>
                      <span className="muted small">
                        {formatDocumentSize(doc.size)} ·{" "}
                        <time dateTime={doc.createdAt}>
                          {dateFormat.format(new Date(doc.createdAt))}
                        </time>
                      </span>
                      {doc.tags.length > 0 && (
                        <div className="project-document-tags">
                          {doc.tags.map((tag) => (
                            <span key={tag} className="chip">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="inline-actions">
                      <Button
                        type="button"
                        size="sm"
                        aria-label={`Abrir ${doc.name}`}
                        onClick={() => open(doc)}
                      >
                        Abrir
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        aria-label={`Renombrar ${doc.name}`}
                        onClick={() => setEditing(doc)}
                      >
                        Renombrar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        aria-label={`Eliminar ${doc.name}`}
                        onClick={() => void remove(doc)}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {editing && <DocumentRenameDialog document={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}
