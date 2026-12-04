"use client";

import { useState } from "react";
import { Check, Edit3, FolderOpen, Plus, Trash2 } from "@/components/ui/icons";
import { Button, Input, Select } from "@/components/ui";
import { ShareMenu } from "@/components/ui/ShareMenu";
import { Modal } from "@/components/ui/Modal";
import { ClientPicker } from "@/components/ui/ClientPicker";
import { toast } from "@/components/ui/Feedback";
import type { Project, ProjectStatus } from "@/lib/offline/db";
import { PROJECT_STATUSES, PROJECT_TYPOLOGIES } from "@/lib/projects/labels";

export interface ProjectListProps {
  projects: Project[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}

export function ProjectList({
  projects,
  selectedId,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
}: ProjectListProps) {
  return (
    <aside className="project-sidebar">
      <div className="project-selector">
        <ShareMenu
          label="Cambiar"
          ariaLabel="Cambiar proyecto"
          triggerIcon={<FolderOpen size={15} aria-hidden="true" />}
          items={[
            ...projects.map((project) => ({
              label: project.name,
              current: project.id === selectedId,
              icon:
                project.id === selectedId ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <FolderOpen size={16} aria-hidden="true" />
                ),
              onSelect: () => onSelect(project.id),
            })),
            {
              label: "Nuevo proyecto",
              icon: <Plus size={16} aria-hidden="true" />,
              onSelect: onCreate,
            },
          ]}
        />
      </div>
      <div className="project-sidebar-header">
        <div>
          <div className="eyebrow">Espacios locales</div>
          <h2>Proyectos</h2>
        </div>
        <Button size="sm" variant="secondary" type="button" onClick={onCreate}>
          <Plus size={14} aria-hidden="true" /> Nuevo proyecto
        </Button>
      </div>
      <div className="project-list">
        {projects.map((project) => (
          <div
            className={"project-list-item " + (project.id === selectedId ? "active" : "")}
            key={project.id}
          >
            <button
              type="button"
              aria-current={project.id === selectedId ? "true" : undefined}
              onClick={() => onSelect(project.id)}
            >
              <FolderOpen size={16} aria-hidden="true" />
              <span>
                <strong>{project.name}</strong>
                <small>{project.location || "Sin ubicación"}</small>
              </span>
              {project.syncState === "pending" && (
                <span className="sync-dot" title="Pendiente de sync" />
              )}
            </button>
            <div className="project-item-actions">
              <button
                type="button"
                onClick={() => onEdit(project)}
                aria-label={"Editar " + project.name}
              >
                <Edit3 size={13} />
              </button>
              <button
                type="button"
                onClick={() => onDelete(project)}
                aria-label={"Eliminar " + project.name}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

export type ProjectForm = Pick<
  Project,
  "name" | "location" | "typology" | "status" | "client" | "clientId"
>;

export function ProjectDialog({
  project,
  onClose,
  onSave,
}: {
  project: Project | null;
  onClose: () => void;
  onSave: (input: ProjectForm) => Promise<void>;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const [client, setClient] = useState(project?.client ?? "");
  const [clientId, setClientId] = useState(project?.clientId);
  const [location, setLocation] = useState(project?.location ?? "Lima, Perú");
  const [typology, setTypology] = useState(project?.typology ?? "vivienda");
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? "activo");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const nameError = submitted && !name.trim();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        client: client.trim(),
        clientId,
        location,
        typology,
        status,
      });
      onClose();
    } catch {
      toast("No se pudo guardar el proyecto en este dispositivo. Inténtalo de nuevo.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      className="project-dialog"
      title={project ? "Editar ficha" : "Nuevo proyecto"}
      onClose={onClose}
    >
      <form onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label htmlFor="project-name">Nombre</label>
          <Input
            id="project-name"
            data-initial-focus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Casa Miraflores"
            aria-required="true"
            aria-invalid={nameError || undefined}
            aria-describedby={nameError ? "project-name-error" : undefined}
          />
          {nameError && (
            <span className="field-error small" id="project-name-error">
              Ingresa el nombre del proyecto.
            </span>
          )}
        </div>
        <ClientPicker
          id="project-client"
          saveDocument=""
          value={client}
          clientId={clientId}
          onChange={(name) => {
            setClient(name);
            setClientId(undefined);
          }}
          onSelect={(selected) => {
            setClient(selected.name);
            setClientId(selected.id);
          }}
        />
        <div className="field">
          <label htmlFor="project-location">Ubicación</label>
          <Input
            id="project-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        </div>
        <Select
          label="Tipología"
          value={typology}
          onChange={(event) => setTypology(event.target.value)}
          options={PROJECT_TYPOLOGIES}
        />
        <Select
          label="Estado"
          value={status}
          onChange={(event) => setStatus(event.target.value as ProjectStatus)}
          options={PROJECT_STATUSES}
        />
        <div className="dialog-actions">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            <Check size={15} /> {project ? "Guardar cambios" : "Crear proyecto"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
