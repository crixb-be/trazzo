"use client";

import { BookOpen, FileText, Ruler } from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { MeasuresWorkspace } from "@/components/medidas/MeasuresWorkspace";
import { LIBRARY_PATH, getLibraryNorm } from "@/lib/normativa/library";
import { NormativaLink } from "./NormativaLink";
import { NormativaCatalog } from "./NormativaCatalog";
import { NormativaLibrary } from "./NormativaLibrary";

export function NormativaWorkspace() {
  const params = useSearchParams();
  const showMeasures = params.get("tab") === "medidas";
  const showLibrary = !showMeasures && params.get("vista") === "biblioteca";
  const showCards = !showMeasures && !showLibrary;
  const query = params.toString();
  const currentHref = query ? "/normativa?" + query : "/normativa";
  const category = params.get("cat");
  const catalogHref = category ? "/normativa?cat=" + encodeURIComponent(category) : "/normativa";
  const measuresHref =
    "/normativa?tab=medidas" + (category ? "&cat=" + encodeURIComponent(category) : "");

  return (
    <>
      <nav className="normativa-tabs" aria-label="Secciones de Normativa">
        <div className="segmented normativa-view-switch">
          <NormativaLink
            href={showCards ? currentHref : catalogHref}
            aria-current={showCards ? "page" : undefined}
          >
            <FileText size={17} aria-hidden="true" />
            Fichas
          </NormativaLink>
          <NormativaLink href={LIBRARY_PATH} aria-current={showLibrary ? "page" : undefined}>
            <BookOpen size={17} aria-hidden="true" />
            Biblioteca
          </NormativaLink>
        </div>
        <NormativaLink
          className="normativa-measures-link"
          href={showMeasures ? currentHref : measuresHref}
          aria-current={showMeasures ? "page" : undefined}
        >
          <Ruler size={17} aria-hidden="true" />
          Medidas de bolsillo
        </NormativaLink>
      </nav>
      {showMeasures ? (
        <MeasuresWorkspace />
      ) : showLibrary ? (
        <NormativaLibrary
          normCode={getLibraryNorm(params.get("norm"))?.code}
          showDocuments={params.get("documentos") === "1"}
          documentId={params.get("documento")}
        />
      ) : (
        <NormativaCatalog />
      )}
    </>
  );
}
