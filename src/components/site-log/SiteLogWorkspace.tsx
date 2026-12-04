"use client";

import { Mic, NotebookPen, Plus } from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { LoadingState } from "@/components/ui/LoadingState";
import { useActiveProject } from "@/lib/projects/active-project";
import { useProjects } from "@/lib/offline/hooks";
import { useSiteLog, useSiteLogs } from "@/lib/offline/site-logs";
import { VISIT_TYPES } from "@/lib/projects/site-log";
import { SiteLogEditor } from "./SiteLogEditor";

function visitUrl(projectId: string | null, logId?: string, mode?: "visita" | "nota") {
  const query = new URLSearchParams();
  if (projectId) query.set("project", projectId);
  if (logId) query.set("log", logId);
  else if (mode) query.set("mode", mode);
  return "/bitacora" + (query.size ? "?" + query : "");
}

export function SiteLogWorkspace() {
  const params = useSearchParams();
  const logId = params.get("log");
  const projectId = params.get("project");
  const mode = params.get("mode");
  const open = !!logId || mode === "visita" || mode === "nota";
  const quick = !logId && mode === "nota";
  const activeProject = useActiveProject();
  const [filter, setFilter] = useState<{ context: string | null; project: string | null }>();
  const projectFilter = filter?.context === projectId ? filter.project : projectId;
  const [draftKey, setDraftKey] = useState(0);
  const logs = useSiteLogs(projectFilter ?? undefined);
  const log = useSiteLog(logId);
  const projects = useProjects();
  const defaultProject =
    projects?.find((project) => project.id === projectFilter)?.id ?? activeProject?.id ?? null;
  function navigate(path: string) {
    if (path === window.location.pathname + window.location.search) setDraftKey((key) => key + 1);
    else window.history.pushState(null, "", path);
  }

  return (
    <div className="site-log-page">
      <header className="page-intro">
        <h1 className="page-title">Bitácora de obra</h1>
        <p className="lead">Registra visitas, acuerdos y fotos de obra por proyecto.</p>
      </header>
      {projects === undefined ? (
        <LoadingState label="Cargando visitas…" />
      ) : (
        <>
          <div className="inline-actions site-log-entry-actions">
            <Button
              type="button"
              variant="primary"
              aria-expanded={open && !logId && !quick}
              onClick={() => navigate(visitUrl(projectFilter, undefined, "visita"))}
            >
              <Plus size={16} aria-hidden="true" /> Nueva visita
            </Button>
            <Button
              type="button"
              aria-expanded={quick}
              onClick={() => navigate(visitUrl(projectFilter, undefined, "nota"))}
            >
              <Mic size={16} aria-hidden="true" /> Nota rápida
            </Button>
          </div>
          <div className={"site-log-layout" + (open ? " site-log-layout-open" : "")}>
            <Card className="site-log-list">
              <h2>Visitas registradas</h2>
              <label>
                Filtrar por proyecto
                <select
                  className="input"
                  value={projectFilter ?? ""}
                  onChange={(event) =>
                    setFilter({ context: projectId, project: event.target.value || null })
                  }
                >
                  <option value="">Todos los proyectos</option>
                  {projectFilter && !projects.some((project) => project.id === projectFilter) && (
                    <option value={projectFilter}>Proyecto eliminado</option>
                  )}
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </label>
              {logs.length ? (
                <ul role="list" aria-label="Visitas de obra">
                  {logs.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        aria-current={logId === entry.id ? "true" : undefined}
                        onClick={() => void navigate(visitUrl(projectId, entry.id))}
                      >
                        <NotebookPen size={18} aria-hidden="true" />
                        <span>
                          <strong>{VISIT_TYPES[entry.visitType]}</strong>
                          <small>
                            {entry.projectId
                              ? (projects.find((project) => project.id === entry.projectId)?.name ??
                                "Proyecto eliminado")
                              : "Sin proyecto"}
                          </small>
                        </span>
                        <time className="mono small" dateTime={entry.visitDate}>
                          {entry.visitDate.split("-").reverse().join("/")}
                        </time>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Aún no hay visitas registradas.</p>
              )}
            </Card>
            {open &&
              (logId && log === undefined ? (
                <LoadingState label="Cargando visita…" />
              ) : logId && !log ? (
                <Card>
                  <p>Esta visita ya no está disponible.</p>
                </Card>
              ) : (
                <SiteLogEditor
                  key={(logId ?? "new:" + (projectId ?? "") + ":" + mode) + ":" + draftKey}
                  log={logId ? (log ?? null) : null}
                  projectId={defaultProject}
                  quick={quick}
                  onClose={() => navigate(visitUrl(projectId))}
                  projects={projects}
                  onSaved={(id) => {
                    if (id !== logId)
                      window.history.replaceState(null, "", visitUrl(projectId, id));
                  }}
                  onDeleted={() => window.history.replaceState(null, "", visitUrl(projectId))}
                />
              ))}
          </div>
        </>
      )}
    </div>
  );
}
