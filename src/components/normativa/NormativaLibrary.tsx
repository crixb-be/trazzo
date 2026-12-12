"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, FileText, FolderOpen } from "@/components/ui/icons";
import { LIBRARY_PATH, RNE_LIBRARY } from "@/lib/normativa/library";
import { NormativaLink } from "./NormativaLink";
import { OfficialSourceLinks } from "./OfficialSourceLinks";
import { LibraryDocuments } from "./LibraryDocuments";
import { A130Index, G040Definitions } from "./LibraryReferenceIndexes";

const groups = [...new Set(RNE_LIBRARY.map(({ group }) => group))];

export function NormativaLibrary({
  normCode,
  showDocuments,
  documentId,
}: {
  normCode?: string;
  showDocuments: boolean;
  documentId: string | null;
}) {
  const focusedSummary = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!normCode || showDocuments || documentId) return;
    const frame = requestAnimationFrame(() => {
      focusedSummary.current?.focus({ preventScroll: true });
      focusedSummary.current?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [normCode, showDocuments, documentId]);

  const documentNorm = showDocuments ? normCode : undefined;

  return (
    <div className="catalog-page normativa-library">
      <header className="page-intro">
        <h1 className="page-title">Biblioteca</h1>
        <p className="lead">
          Consulta las fuentes oficiales de cada norma y guarda tus documentos para revisarlos sin
          conexión.
        </p>
        <p className="legal">
          Los valores de las fichas son referenciales. Verifica la versión oficial vigente antes de
          usarlos en un expediente.
        </p>
      </header>
      {groups.map((group) => (
        <section className="norm-library-group" key={group}>
          <h2>{group === "Complementaria" ? "Normas complementarias" : group}</h2>
          <ul className="norm-library-list">
            {RNE_LIBRARY.filter((norm) => norm.group === group).map((norm) => {
              const focused = normCode === norm.code;
              const encoded = encodeURIComponent(norm.code);
              return (
                <li key={norm.code} className={focused ? "norm-library-focused" : undefined}>
                  <details open={focused ? true : undefined}>
                    <summary ref={focused ? focusedSummary : undefined}>
                      <span className="mono norm-code">{norm.code}</span>
                      <span className="norm-library-summary">
                        <strong>{norm.title}</strong>
                        <span className="muted small">
                          {norm.cardCount === 1 ? "1 ficha" : norm.cardCount + " fichas"} ·{" "}
                          {norm.verifiedCount} verificadas / {norm.pendingCount} por verificar
                        </span>
                        <span className="muted small">
                          {norm.latestResolution ?? "Resolución por confirmar"}
                        </span>
                        {!norm.isRne && (
                          <span className="muted small">{norm.issuer} · Fuera del RNE</span>
                        )}
                      </span>
                      <ChevronDown size={17} aria-hidden="true" />
                    </summary>
                    <div className="norm-library-sources">
                      <OfficialSourceLinks links={norm.officialLinks} />
                      <div className="norm-library-actions">
                        <NormativaLink className="btn btn-sm" href={"/normativa?norm=" + encoded}>
                          <FileText size={16} aria-hidden="true" /> Ver fichas
                        </NormativaLink>
                        <NormativaLink
                          className="btn btn-sm"
                          href={LIBRARY_PATH + "&norm=" + encoded + "&documentos=1"}
                          scroll={false}
                        >
                          <FolderOpen size={16} aria-hidden="true" /> Mis PDF
                        </NormativaLink>
                      </div>
                      {norm.code === "A.130" && <A130Index />}
                      {norm.code === "G.040" && <G040Definitions />}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <LibraryDocuments
        key={documentNorm ?? ""}
        normCode={documentNorm}
        focusSection={showDocuments}
        documentId={documentId}
      />
    </div>
  );
}
