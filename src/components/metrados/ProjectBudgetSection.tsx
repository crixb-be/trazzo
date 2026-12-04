"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Card, NumberField } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { Check, Edit3 } from "@/components/ui/icons";
import { DEFAULT_BUDGET_SETTINGS } from "@/data/apu-defaults";
import { budgetSummaryRows, type BudgetLine, type BudgetResult } from "@/lib/calculators/budget";
import { formatPen } from "@/lib/calculators/fees";
import { saveProjectBudget } from "@/lib/offline/budgets";
import type { BudgetCrew, ProjectBudget } from "@/lib/offline/db";
import {
  budgetItemSchema,
  budgetSettingsSchema,
  MAX_SCHEDULE_WEEK,
} from "@/lib/projects/budget-schema";

const metradoPrompt = (unit: string) => `Indica el metrado de la partida (${unit})`;
const formatQuantity = (value: number) =>
  value.toLocaleString("es-PE", { maximumFractionDigits: 3 });

const roles = [
  ["operario", "Operario"],
  ["oficial", "Oficial"],
  ["peon", "Peón"],
] as const;
const rates = [
  ["overheadPct", "Gastos generales"],
  ["profitPct", "Utilidad"],
  ["toolsPct", "Herramientas manuales"],
] as const;

type CrewDraft = Record<keyof BudgetCrew, number | null>;

function CrewFields({
  crew,
  onChange,
  unit,
  disabled,
}: {
  crew: CrewDraft;
  onChange: (crew: CrewDraft) => void;
  unit?: string;
  disabled: boolean;
}) {
  return (
    <div className="takeoff-budget-fields">
      {roles.map(([role, label]) => (
        <NumberField
          key={role}
          label={label}
          unit={unit}
          min={0}
          value={crew[role]}
          onValueChange={(value) => onChange({ ...crew, [role]: value })}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

type SettingsDraft = Record<(typeof rates)[number][0], number | null> & {
  igv: boolean;
  wages: CrewDraft;
};

function BudgetSettingsCard({
  projectId,
  budget,
}: {
  projectId: string;
  budget: ProjectBudget | null | undefined;
}) {
  const taxId = useId();
  const [draft, setDraft] = useState<SettingsDraft>();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const settings = draft ?? budget ?? DEFAULT_BUDGET_SETTINGS;
  const parsed = budgetSettingsSchema.safeParse(settings);
  const disabled = saving || budget === undefined;

  function change(patch: Partial<SettingsDraft>) {
    setDraft({ ...settings, ...patch });
    setStatus("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !parsed.success) return;
    setSaving(true);
    setStatus("");
    try {
      await saveProjectBudget(projectId, { settings: parsed.data });
      setDraft(undefined);
      setStatus("Configuración guardada.");
    } catch {
      setStatus("No se pudo guardar la configuración.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="takeoff-budget-card">
      <h4>Configuración del presupuesto</h4>
      <form className="takeoff-budget-stack" onSubmit={(event) => void save(event)}>
        <div className="takeoff-budget-fields">
          {rates.map(([key, label]) => (
            <NumberField
              key={key}
              label={label}
              unit="%"
              min={0}
              hint={key === "toolsPct" ? "Sobre la mano de obra" : "Sobre el costo directo"}
              value={settings[key]}
              onValueChange={(value) => change({ [key]: value })}
              disabled={disabled}
            />
          ))}
        </div>
        <div>
          <span id={taxId}>Impuesto</span>
          <div className="takeoff-budget-igv" role="group" aria-labelledby={taxId}>
            {[true, false].map((igv) => (
              <button
                key={String(igv)}
                type="button"
                aria-pressed={settings.igv === igv}
                disabled={disabled}
                onClick={() => change({ igv })}
              >
                {settings.igv === igv && <Check size={14} aria-hidden="true" />}
                {igv ? "Con IGV" : "Sin IGV"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h5>Jornales por 8 h, incluidos beneficios</h5>
          <p className="muted small">
            Jornales referenciales: actualízalos con la tabla vigente de Construcción Civil
          </p>
          <CrewFields
            crew={settings.wages}
            onChange={(wages) => change({ wages })}
            unit="S/ por jornada"
            disabled={disabled}
          />
        </div>
        <div className="takeoff-budget-actions">
          <Button
            type="submit"
            size="sm"
            disabled={disabled || !parsed.success || (!!budget && !draft)}
          >
            {saving ? "Guardando…" : "Guardar configuración"}
          </Button>
          <span className="small muted" role="status">
            {status}
          </span>
        </div>
      </form>
    </Card>
  );
}

function ApuDialog({
  projectId,
  line,
  onClose,
}: {
  projectId: string;
  line: BudgetLine;
  onClose: () => void;
}) {
  const [initialMeasurement] = useState({ metrado: line.metrado, unit: line.unit });
  const [metrado, setMetrado] = useState(initialMeasurement.metrado);
  const [unit, setUnit] = useState(initialMeasurement.unit);
  const [yieldPerDay, setYieldPerDay] = useState<number | null>(line.apu.yieldPerDay);
  const [crew, setCrew] = useState<CrewDraft>(line.apu.crew);
  const [equipmentPen, setEquipmentPen] = useState<number | null>(line.apu.equipmentPen);
  const [chapter, setChapter] = useState(line.chapter);
  const [startWeek, setStartWeek] = useState(line.apu.startWeek);
  const [durationWeeks, setDurationWeeks] = useState(line.apu.durationWeeks);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const chapterId = useId();
  const unitId = useId();
  const unitLabel = unit.trim();
  const validMetrado = metrado !== null && (!line.grouped || metrado > 0);
  const metradoChanged = metrado !== initialMeasurement.metrado;
  const parsed = budgetItemSchema.safeParse({
    ...(metradoChanged ? { metrado } : {}),
    ...(unitLabel !== initialMeasurement.unit || (line.grouped && metradoChanged)
      ? { unit: unitLabel }
      : {}),
    yieldPerDay,
    crew,
    equipmentPen,
    chapter: chapter.trim() || undefined,
    startWeek,
    durationWeeks,
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success || !validMetrado || saving) return;
    setSaving(true);
    setError("");
    try {
      await saveProjectBudget(projectId, { partidaKey: line.key, item: parsed.data });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el APU.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Editar APU"
      description={line.name}
      className="takeoff-budget-modal"
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form className="takeoff-budget-stack" onSubmit={(event) => void save(event)}>
        <div className="takeoff-budget-fields">
          <NumberField
            label="Metrado"
            unit={unitLabel}
            min={0}
            value={metrado}
            hint={
              line.grouped && metrado === null ? metradoPrompt(unitLabel || line.unit) : undefined
            }
            error={line.grouped && metrado === 0 ? "Ingresa un metrado mayor que cero." : undefined}
            onValueChange={setMetrado}
            disabled={saving}
          />
          <div className="field">
            <label htmlFor={unitId}>Unidad</label>
            <input
              id={unitId}
              className="input"
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              disabled={saving}
              required
            />
          </div>
        </div>
        <div className="takeoff-budget-fields">
          <NumberField
            label="Rendimiento"
            unit={unitLabel ? unitLabel + "/día" : undefined}
            hint="Producción diaria de la cuadrilla"
            min={0}
            value={yieldPerDay}
            onValueChange={setYieldPerDay}
            disabled={saving}
          />
          <NumberField
            label="Equipo"
            unit={unitLabel ? "S/ por " + unitLabel : undefined}
            min={0}
            value={equipmentPen}
            onValueChange={setEquipmentPen}
            disabled={saving}
          />
        </div>
        <div>
          <h3>Cuadrilla</h3>
          <CrewFields crew={crew} onChange={setCrew} disabled={saving} />
        </div>
        <div className="field">
          <label htmlFor={chapterId}>Capítulo</label>
          <input
            id={chapterId}
            className="input"
            value={chapter}
            onChange={(event) => setChapter(event.target.value)}
            disabled={saving}
          />
        </div>
        <div className="takeoff-budget-fields">
          <NumberField
            label="Semana de inicio"
            min={1}
            max={MAX_SCHEDULE_WEEK}
            value={startWeek ?? null}
            placeholder={String(line.startWeek)}
            onValueChange={(value, empty) => setStartWeek(empty ? undefined : (value ?? NaN))}
            error={
              startWeek !== undefined && !Number.isInteger(startWeek)
                ? "Ingresa una semana entera."
                : undefined
            }
            disabled={saving}
          />
          <NumberField
            label="Duración en semanas"
            min={1}
            max={MAX_SCHEDULE_WEEK}
            value={durationWeeks ?? null}
            placeholder={String(line.durationWeeks)}
            onValueChange={(value, empty) => setDurationWeeks(empty ? undefined : (value ?? NaN))}
            error={
              durationWeeks !== undefined && !Number.isInteger(durationWeeks)
                ? "Ingresa semanas enteras."
                : undefined
            }
            disabled={saving}
          />
        </div>
        <p className="muted small">
          Deja las semanas en blanco para que el cronograma las calcule.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="takeoff-budget-actions">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={saving || !parsed.success || !validMetrado}
          >
            {saving ? "Guardando…" : "Guardar APU"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ProjectBudgetSection({
  projectId,
  budget,
  result,
}: {
  projectId: string;
  budget: ProjectBudget | null | undefined;
  result: BudgetResult;
}) {
  const headingId = useId();
  const scheduleId = useId();
  const [editing, setEditing] = useState<string>();
  const editedLine = result.lines.find((line) => line.key === editing);

  return (
    <section className="takeoff-budget-stack takeoff-budget" aria-labelledby={headingId}>
      <div>
        <h3 id={headingId}>Presupuesto de obra</h3>
        <p className="muted small">Rendimientos referenciales, edítalos en cada APU.</p>
        {budget === null && result.lines.length > 0 && (
          <p className="muted small">
            Guarda la configuración o un APU para actualizar el total del proyecto.
          </p>
        )}
      </div>
      <BudgetSettingsCard projectId={projectId} budget={budget} />
      <Card className="takeoff-budget-card">
        <h4>Análisis de precios unitarios</h4>
        {result.lines.length === 0 ? (
          <p className="muted">Agrega partidas al metrado para calcular el presupuesto.</p>
        ) : (
          <ul className="takeoff-budget-lines">
            {result.lines.map((line) => (
              <li key={line.key}>
                <div>
                  <strong>{line.name}</strong>
                  <div className="takeoff-budget-tags">
                    <span className="badge">{line.chapter}</span>
                    {line.metrado !== null && (
                      <span className="badge">
                        {formatQuantity(line.metrado)} {line.unit}
                      </span>
                    )}
                  </div>
                  {line.metrado === null && (
                    <p className="muted small">{metradoPrompt(line.unit)}</p>
                  )}
                </div>
                <dl className="takeoff-budget-costs">
                  {(
                    [
                      ["Materiales / und.", line.materialUnit],
                      ["Mano de obra / und.", line.laborUnit],
                      ["Equipo y herr. / und.", line.equipmentAndToolsUnit],
                      ["Precio unitario", line.unitTotal],
                    ] as const
                  ).map(([label, amount]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{amount === null ? "—" : formatPen(amount)}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>Parcial</dt>
                    <dd>
                      <strong>{formatPen(line.partial)}</strong>
                    </dd>
                  </div>
                </dl>
                <Button
                  size="sm"
                  disabled={budget === undefined}
                  aria-label={"Editar APU de " + line.name}
                  onClick={() => setEditing(line.key)}
                >
                  <Edit3 size={14} aria-hidden="true" /> Editar APU
                </Button>
                <details className="takeoff-budget-materials">
                  <summary>Materiales de la partida</summary>
                  <ul>
                    {line.materials.map(({ code, name, quantity, unit, cost }) => (
                      <li key={code}>
                        {name} · {formatQuantity(quantity)}
                        {unit ? " " + unit : ""} · {formatPen(cost)}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {result.lines.length > 0 && (
        <>
          <Card className="takeoff-budget-card">
            <h4>Resumen del presupuesto</h4>
            <dl className="takeoff-budget-summary">
              {budgetSummaryRows(result.totals).map(([label, amount]) => (
                <div key={label} className={label === "Total" ? "takeoff-budget-total" : undefined}>
                  <dt>{label}</dt>
                  <dd>{amount === null ? "Por calcular" : formatPen(amount)}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card className="takeoff-budget-card">
            <h4 id={scheduleId}>Cronograma valorizado</h4>
            <p className="muted small">
              Costo directo por mes de cuatro semanas. La duración automática usa cinco jornadas por
              semana.
            </p>
            <table className="takeoff-budget-schedule" aria-labelledby={scheduleId}>
              <thead>
                <tr>
                  <th scope="col">Mes</th>
                  <th scope="col">Valorización</th>
                  <th scope="col">Acumulado</th>
                </tr>
              </thead>
              <tbody>
                {result.schedule.map((period) => (
                  <tr key={period.month}>
                    <th scope="row">{period.month}</th>
                    <td>
                      {formatPen(period.amount)}
                      <div className="takeoff-budget-bar" aria-hidden="true">
                        <span style={{ width: period.monthPct + "%" }} />
                      </div>
                    </td>
                    <td>
                      {formatPen(period.accumulated)}
                      <span className="muted small">{period.accumulatedPct.toFixed(2)} %</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
      {editedLine && (
        <ApuDialog projectId={projectId} line={editedLine} onClose={() => setEditing(undefined)} />
      )}
    </section>
  );
}
