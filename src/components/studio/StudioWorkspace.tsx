"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowUpRight, Briefcase, IdCard, Network } from "@/components/ui/icons";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ClientAgenda } from "./ClientAgenda";
import { useState } from "react";
import { Card, EmptyState, Select } from "@/components/ui";
import { loadCustomFeeRates } from "@/lib/offline/fee-rates";
import { getStudioProfile } from "@/lib/offline/profile";
import { ProjectChecklist } from "@/components/metrados/ProjectChecklist";
import { useProjects } from "@/lib/offline/hooks";
import { useActiveProject } from "@/lib/projects/active-project";
import { useLegacyChecklistMigration } from "@/lib/studio/use-checklist-migration";

const tools = [
  {
    href: "/matriz",
    title: "Matriz de Relaciones Ponderadas",
    description: "Lámina diagonal de anteproyecto.",
    icon: Network,
    family: "pizarra",
  },
  {
    href: "/honorarios",
    title: "Honorarios y Propuestas",
    description: "Prepara propuestas económicas y contratos con el membrete del estudio.",
    icon: Briefcase,
    family: "terracota",
  },
] as const;

export function StudioWorkspace() {
  const projects = useProjects();
  const clientQuery = useSearchParams().get("cliente") ?? "";
  const active = useActiveProject();
  const [selectedId, setSelectedId] = useState<string>();
  useLegacyChecklistMigration(projects?.length);
  const activeProjects = projects?.filter(({ status }) => status === "activo") ?? [];
  const project =
    activeProjects.find(({ id }) => id === (selectedId ?? active?.id)) ?? activeProjects[0];
  const studio = useLiveQuery(async () => {
    try {
      const [profile, customRates] = await Promise.all([getStudioProfile(), loadCustomFeeRates()]);
      return { profile, hasCustomRates: customRates !== null };
    } catch {
      return null;
    }
  }, []);

  return (
    <div className="studio-page">
      <header className="page-intro">
        <div className="eyebrow">Herramientas del estudio</div>
        <h1 className="page-title">Estudio profesional</h1>
        <p className="lead">
          Organiza anteproyectos, expedientes y propuestas de tu práctica profesional.
        </p>
      </header>

      <div className="studio-grid">
        <ClientAgenda key={clientQuery} initialQuery={clientQuery} projects={projects} />
        {tools.map(({ href, title, description, icon: Icon, family }) => (
          <Link
            key={href}
            className="surface-card studio-card studio-tool"
            href={href}
            data-family={family}
          >
            <span className="tile-icon" aria-hidden="true">
              <Icon size={20} weight="duotone" />
            </span>
            <div>
              <h2>{title}</h2>
              <p className="muted">{description}</p>
            </div>
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        ))}

        <div className="studio-card project-studio-expediente">
          {projects === undefined ? (
            <p className="muted small" role="status">
              Cargando proyectos…
            </p>
          ) : project ? (
            <>
              <Select
                label="Proyecto"
                options={activeProjects.map(({ id, name }) => ({ value: id, label: name }))}
                value={project.id}
                onChange={(event) => setSelectedId(event.target.value)}
              />
              <ProjectChecklist key={project.id} projectId={project.id} />
            </>
          ) : (
            <EmptyState
              title="Aún no tienes proyectos activos"
              description="Crea un proyecto para organizar su checklist del expediente."
              action={
                <Link className="btn btn-primary" href="/metrados">
                  Ir a Proyectos
                </Link>
              }
            />
          )}
        </div>

        <Card
          className="surface-card studio-card studio-identity"
          aria-labelledby="studio-identity-title"
        >
          <div className="studio-card-heading" data-family="arena">
            <span className="tile-icon" aria-hidden="true">
              <IdCard size={20} weight="duotone" />
            </span>
            <h2 id="studio-identity-title">Identidad y Tarifario del Estudio</h2>
          </div>
          {studio === undefined ? (
            <p className="muted">Cargando datos del estudio…</p>
          ) : studio === null ? (
            <p className="muted">No se pudo leer la información del estudio en este dispositivo.</p>
          ) : (
            <dl className="studio-details">
              <dt>Estudio</dt>
              <dd>{studio.profile.studioName.trim() || "Por registrar"}</dd>
              <dt>CAP</dt>
              <dd>{studio.profile.capNumber.trim() || "Por registrar"}</dd>
              <dt>RUC</dt>
              <dd>{studio.profile.ruc.trim() || "Por registrar"}</dd>
              <dt>Tarifario</dt>
              <dd>{studio.hasCustomRates ? "Personalizado" : "Base"}</dd>
            </dl>
          )}
          <div className="inline-actions">
            <Link className="btn btn-sm" href="/cuenta#datos-estudio">
              Editar datos del estudio
            </Link>
            <Link className="btn btn-sm" href="/honorarios">
              Tarifario base
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
