"use client";

import { useId, type FormEvent } from "react";
import { Button, Card } from "@/components/ui";
import { confirmDialog, toast } from "@/components/ui/Feedback";
import { Check } from "@/components/ui/icons";
import { saveProjectChecklist } from "@/lib/offline/checklists";
import { useProjectChecklist } from "@/lib/offline/hooks";
import { CHECKLIST_GROUPS, checklistProgress, type ChecklistItemId } from "@/lib/studio/checklist";

export function ProjectChecklist({ projectId }: { projectId: string }) {
  const checklist = useProjectChecklist(projectId);
  const headingId = useId();
  const checked = checklist?.checked ?? {};
  const progress = checklistProgress(checked);
  const canReset = progress.completed > 0 || Object.keys(checklist?.notes ?? {}).length > 0;

  async function save(change: Parameters<typeof saveProjectChecklist>[1]) {
    try {
      await saveProjectChecklist(projectId, change);
      if ("note" in change) toast("Nota guardada.", "ok");
    } catch {
      toast("No se pudo guardar el checklist del expediente.", "error");
    }
  }

  async function reset() {
    if (
      await confirmDialog({
        title: "Reiniciar checklist",
        message: "Se borrarán las marcas y notas del checklist de este proyecto.",
        confirmLabel: "Reiniciar",
        danger: true,
      })
    ) {
      await save({ reset: true });
    }
  }

  function saveNote(event: FormEvent<HTMLFormElement>, itemId: ChecklistItemId) {
    event.preventDefault();
    const note = new FormData(event.currentTarget).get("note");
    if (typeof note === "string") void save({ itemId, note });
  }

  return (
    <Card className="project-expediente-card" aria-labelledby={headingId}>
      <div className="project-expediente-heading">
        <div>
          <h2 id={headingId}>Checklist del expediente</h2>
          <p className="small muted" role="status">
            {checklist === undefined
              ? "Cargando checklist…"
              : `${progress.completed} de ${progress.total} verificados`}
          </p>
        </div>
        <Button size="sm" variant="ghost" disabled={!canReset} onClick={() => void reset()}>
          Reiniciar
        </Button>
      </div>
      {checklist !== undefined && (
        <>
          <progress
            value={progress.completed}
            max={progress.total}
            aria-label="Progreso total del expediente RNE"
          />
          {CHECKLIST_GROUPS.map(({ name, code, items }) => {
            const group = checklistProgress(checked, items);
            return (
              <fieldset key={name} className="project-checklist-group">
                <legend>{name}</legend>
                <p className="small muted">
                  {code} · {group.completed} de {group.total} verificados
                </p>
                {items.map(({ id, label }) => {
                  const verified = Object.hasOwn(checked, id);
                  const note = checklist?.notes?.[id] ?? "";
                  return (
                    <div key={id} className="project-checklist-item" data-checked={verified}>
                      <label className="project-checklist-toggle">
                        <span className="project-checklist-box">
                          <input
                            type="checkbox"
                            checked={verified}
                            onChange={(event) =>
                              void save({ itemId: id, checked: event.target.checked })
                            }
                          />
                          <Check size={14} aria-hidden="true" />
                        </span>
                        <span>{label}</span>
                      </label>
                      <details className="project-checklist-note">
                        <summary aria-label={`${note ? "Editar nota" : "Agregar nota"}: ${label}`}>
                          {note ? "Editar nota" : "Agregar nota"}
                        </summary>
                        <form onSubmit={(event) => saveNote(event, id)}>
                          <label className="field">
                            <span>Nota (opcional)</span>
                            <textarea
                              className="input"
                              key={note}
                              name="note"
                              rows={2}
                              defaultValue={note}
                            />
                          </label>
                          <Button type="submit" size="sm">
                            Guardar nota
                          </Button>
                        </form>
                      </details>
                    </div>
                  );
                })}
              </fieldset>
            );
          })}
        </>
      )}
    </Card>
  );
}
