"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "@/components/ui/icons";
import { useProjectNotes, useProjectPhotos, useProjectQuotes } from "@/lib/offline/project-hub";
import { useSiteLogs } from "@/lib/offline/site-logs";
import { projectStages } from "@/lib/projects/stages";

/**
 * Avance del proyecto como una regla de cuatro tramos: cada tramo se llena al
 * completarse y el tramo en curso late en cobalto. Debajo, una sola tarjeta con el
 * siguiente paso concreto. `compact` es la versión del Inicio (sin encabezado).
 */
export function ProjectStageStepper({
  projectId,
  takeoffsCount,
  compact = false,
}: {
  projectId: string;
  takeoffsCount: number;
  compact?: boolean;
}) {
  const notes = useProjectNotes(projectId);
  const photos = useProjectPhotos(projectId);
  const quotes = useProjectQuotes(projectId);
  const logs = useSiteLogs(projectId);
  const stages = projectStages({
    projectId,
    notes,
    takeoffsCount,
    quotesCount: quotes.length,
    siteLogsCount: logs.length,
    photosCount: photos.length,
  });
  const doneCount = stages.filter((stage) => stage.status === "done").length;
  const current = stages.find((stage) => stage.status === "current");

  return (
    <section
      className={"stage-ruler" + (compact ? " stage-ruler-compact" : "")}
      aria-label="Avance del proyecto"
    >
      {!compact && (
        <div className="stage-ruler-head">
          <h3>Avance del proyecto</h3>
          <span className="mono stage-ruler-count">
            {doneCount}/{stages.length}
          </span>
        </div>
      )}
      <ol className="stage-ruler-track" role="list" aria-label="Etapas del proyecto">
        {stages.map((stage, index) => (
          <li key={stage.id} data-status={stage.status}>
            <Link href={stage.href} aria-current={stage.status === "current" ? "step" : undefined}>
              <span className="stage-ruler-bar" aria-hidden="true" />
              <span className="stage-ruler-label">
                <span className="stage-ruler-index mono" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {stage.label}
              </span>
              {stage.status === "done" && <span className="sr-only">Completada</span>}
            </Link>
          </li>
        ))}
      </ol>
      {current ? (
        <div className="stage-next">
          <div className="stage-next-copy">
            <span className="stage-next-kicker">Siguiente paso · {current.label}</span>
            <p>{current.hint}</p>
          </div>
          <div className="stage-next-actions">
            <Link className="btn btn-primary btn-sm" href={current.href}>
              Continuar <ArrowRight size={14} aria-hidden="true" />
            </Link>
            {current.secondaryHref && !compact && (
              <Link className="btn btn-sm" href={current.secondaryHref}>
                {current.secondaryLabel}
              </Link>
            )}
          </div>
        </div>
      ) : (
        <p className="stage-next stage-next-done">
          <CheckCircle2 size={18} weight="fill" aria-hidden="true" /> Todas las etapas tienen avance
          registrado.
        </p>
      )}
    </section>
  );
}
