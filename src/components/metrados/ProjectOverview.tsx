"use client";

import { projectStatusLabel, projectTypologyLabel } from "@/lib/projects/labels";
import { useRef, useState } from "react";
import Link from "next/link";
import { Button, Card, NumberField } from "@/components/ui";
import type { Project, Takeoff } from "@/lib/offline/db";
import { useProjectChecklist, useProjectDocumentCount } from "@/lib/offline/hooks";
import { checklistProgress } from "@/lib/studio/checklist";
import { saveProject } from "@/lib/offline/repositories";
import type { BudgetResult } from "@/lib/calculators/budget";
import { formatPen } from "@/lib/calculators/fees";
import { projectIndicators } from "@/lib/projects/indicators";
import { ProjectStageStepper } from "./ProjectStageStepper";

export function ProjectOverview({
  project,
  takeoffs,
  budget,
  takeoffsHref,
  expedienteHref,
  onEdit,
}: {
  project: Project;
  takeoffs: Takeoff[];
  budget: BudgetResult | null;
  takeoffsHref: string;
  expedienteHref: string;
  onEdit: () => void;
}) {
  const [area, setArea] = useState<{ value: number | null; previous: string }>();
  const [status, setStatus] = useState("");
  const latest = useRef(0);
  const builtArea = area && area.previous === project.updatedAt ? area.value : project.builtArea;
  const indicators = projectIndicators({ builtArea, takeoffs, budget });
  const checklist = useProjectChecklist(project.id);
  const documents = useProjectDocumentCount(project.id);
  const progress = checklistProgress(checklist?.checked ?? {});

  async function changeArea(value: number | null, empty: boolean) {
    const request = ++latest.current;
    setStatus("");
    if (value === null && !empty) return;
    setArea({ value, previous: project.updatedAt });
    try {
      await saveProject({ id: project.id, builtArea: value });
      if (request === latest.current) setStatus("Guardado");
    } catch {
      if (request === latest.current) {
        setArea(undefined);
        setStatus("No se pudo guardar el área.");
      }
    }
  }

  return (
    <>
      <ProjectStageStepper projectId={project.id} takeoffsCount={takeoffs.length} />
      <div className="project-overview-grid">
        <Card className="project-overview">
          <div className="section-heading">
            <h3>Ficha de obra</h3>
            <Button size="sm" onClick={onEdit}>
              Editar ficha
            </Button>
          </div>
          <dl className="project-details">
            <div>
              <dt>Tipología</dt>
              <dd>{projectTypologyLabel(project.typology) || "Sin definir"}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{projectStatusLabel(project.status)}</dd>
            </div>
          </dl>
          <NumberField
            label="Área techada"
            unit="m²"
            placeholder="Ej. 120"
            min={0}
            max={9999999999.99}
            value={builtArea}
            onValueChange={(value, empty) => void changeArea(value, empty)}
          />
          <span className="small muted" role="status" aria-live="polite">
            {status}
          </span>
        </Card>
        <Card className="project-overview">
          <h3>Indicadores en tiempo real</h3>
          <dl className="project-details">
            <div>
              <dt>Área techada</dt>
              <dd>{indicators.area === null ? "Sin definir" : `${indicators.area} m²`}</dd>
            </div>
            <div>
              <dt>Costo total estimado</dt>
              <dd>{indicators.total === null ? "Sin partidas" : formatPen(indicators.total)}</dd>
            </div>
            <div>
              <dt>Ratio S/ por m²</dt>
              <dd>
                {indicators.costPerSquareMeter === null
                  ? "Por calcular"
                  : formatPen(indicators.costPerSquareMeter)}
              </dd>
            </div>
            <div>
              <dt>Partidas</dt>
              <dd>
                {indicators.count
                  ? `${indicators.count} · ${indicators.chapters.join(", ")}`
                  : "Sin partidas"}
              </dd>
            </div>
          </dl>
          {indicators.area === null && <p>Indica el área techada para calcular el costo por m².</p>}
          {!indicators.count && (
            <p>
              El costo por m² se calcula con tus partidas: total de partidas ÷ área techada.{" "}
              <Link href={takeoffsHref}>Ir a Metrados</Link>
            </p>
          )}
          {checklist !== undefined && documents !== undefined && (
            <p className="small">
              <Link href={expedienteHref}>
                Expediente: {progress.completed} de {progress.total} verificados · {documents}{" "}
                {documents === 1 ? "documento" : "documentos"}
              </Link>
            </p>
          )}
          <p className="muted small">
            {budget && budget.totals.labor > 0
              ? "Incluye mano de obra, GG y utilidad referenciales."
              : "Completa el APU en Metrados y presupuesto para incluir la mano de obra."}
          </p>
        </Card>
      </div>
    </>
  );
}
