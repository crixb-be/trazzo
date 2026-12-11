import { Button, Card, Chip, NumberField, Select } from "@/components/ui";
import { Plus, Trash2 } from "@/components/ui/icons";
import {
  CONDUCTOR_TYPES,
  LOAD_PRESETS,
  SUPPLY_SYSTEMS,
  electricalSummary,
  feederDesign,
  formatInstallationNumber as format,
  maxDemand,
  type FixedLoad,
  type InstallationsState,
  type LoadKind,
  type MaxDemandValues,
} from "@/lib/calculators/installations";
import { CalculatorResult } from "../CalculatorResult";

type ElectricalInputs = InstallationsState["electrical"];

const LOAD_TYPES = Object.entries(LOAD_PRESETS).map(([value, { label }]) => ({ value, label }));
const SYSTEMS = Object.entries(SUPPLY_SYSTEMS).map(([value, { label }]) => ({ value, label }));
const CONDUCTORS = CONDUCTOR_TYPES.map((value) => ({ value, label: value }));
const QUICK_LOADS = [
  { kind: "terma", label: "Terma" },
  { kind: "cocina", label: "Cocina" },
  { kind: "aire", label: "Aire" },
  { kind: "electrobomba", label: "Electrobomba" },
  { kind: "otra", label: "Otra" },
] as const;

function LoadTable({ result }: { result: MaxDemandValues }) {
  return (
    <div className="inst-load-table-wrap">
      <table className="inst-load-table" role="table" aria-label="Cuadro de cargas">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              Descripción
            </th>
            <th role="columnheader" scope="col">
              P. instalada
            </th>
            <th role="columnheader" scope="col">
              <abbr title="Factor de demanda">f. d.</abbr>
            </th>
            <th role="columnheader" scope="col">
              Demanda
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {result.rows.map(({ label, note, ref, installedW, factor, demandW }, index) => (
            <tr role="row" key={index}>
              <th role="rowheader" scope="row">
                {label}
                <small className="muted">
                  {note} · {ref}
                </small>
              </th>
              <td role="cell">
                <span aria-hidden="true">P. instalada</span>
                <strong>{format(installedW)} W</strong>
              </td>
              <td role="cell">
                <span aria-hidden="true">f. d.</span>
                <strong>{format(factor, 4)}</strong>
              </td>
              <td role="cell">
                <span aria-hidden="true">Demanda</span>
                <strong>{format(demandW)} W</strong>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot role="rowgroup">
          <tr role="row">
            <th role="rowheader" scope="row">
              Total · Máxima demanda
            </th>
            <td role="cell">
              <span aria-hidden="true">P. instalada</span>
              <strong>{format(result.installedW)} W</strong>
            </td>
            <td role="cell">
              <span aria-hidden="true">f. d.</span>
              <strong>—</strong>
            </td>
            <td role="cell">
              <span aria-hidden="true">Demanda</span>
              <strong>{format(result.maxDemandW)} W</strong>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function ElectricalPanel({
  input,
  onChange,
}: {
  input: ElectricalInputs;
  onChange: (value: ElectricalInputs) => void;
}) {
  const demand = maxDemand(input);
  const feeder = demand.ok
    ? feederDesign({ ...input.feeder, maxDemandW: demand.values.maxDemandW })
    : undefined;
  const design = feeder?.values;

  function update(patch: Partial<ElectricalInputs>) {
    onChange({ ...input, ...patch });
  }

  function updateFeeder(patch: Partial<ElectricalInputs["feeder"]>) {
    update({ feeder: { ...input.feeder, ...patch } });
  }

  function updateLoad(id: string, patch: Partial<FixedLoad>) {
    update({ loads: input.loads.map((load) => (load.id === id ? { ...load, ...patch } : load)) });
  }

  function addLoad(kind: LoadKind) {
    const ids = new Set(input.loads.map(({ id }) => id));
    let index = input.loads.length + 1;
    while (ids.has(`carga-${index}`)) index += 1;
    update({
      loads: [...input.loads, { id: `carga-${index}`, kind, ...LOAD_PRESETS[kind], quantity: 1 }],
    });
  }

  return (
    <div className="calculator-layout inst-layout">
      <Card className="calculator-inputs inst-inputs">
        <section className="inst-section">
          <h2 className="eyebrow">Cuadro de cargas</h2>
          <NumberField
            label="Área techada"
            unit="m²"
            value={input.area}
            onValueChange={(area) => update({ area: area ?? 0 })}
          />
          <Select
            label="Criterio de demanda"
            value={input.criterion}
            options={[
              { value: "cne", label: "CNE-Utilización 050-200" },
              { value: "conservador", label: "Conservador (cargas fijas al 100 %)" },
            ]}
            onChange={(event) =>
              update({ criterion: event.target.value as typeof input.criterion })
            }
          />
          {input.loads.length > 0 && (
            <ul className="inst-loads">
              {input.loads.map((load, index) => (
                <li className="inst-load" key={load.id}>
                  <div className="inst-load-type">
                    <Select
                      label={`Tipo de carga ${index + 1}`}
                      value={load.kind}
                      options={LOAD_TYPES}
                      onChange={(event) => {
                        const kind = event.target.value as LoadKind;
                        updateLoad(load.id, { kind, ...LOAD_PRESETS[kind] });
                      }}
                    />
                  </div>
                  <NumberField
                    label="Potencia unitaria"
                    unit="W"
                    value={load.watts}
                    onValueChange={(watts) => updateLoad(load.id, { watts: watts ?? 0 })}
                  />
                  <NumberField
                    label="Cantidad"
                    min={1}
                    value={load.quantity}
                    onValueChange={(quantity) => updateLoad(load.id, { quantity: quantity ?? 0 })}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="inst-icon-button"
                    aria-label={`Eliminar carga ${index + 1}: ${load.label}`}
                    onClick={() =>
                      update({ loads: input.loads.filter(({ id }) => id !== load.id) })
                    }
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="inst-load-chips" role="group" aria-label="Agregar cargas fijas">
            {QUICK_LOADS.map(({ kind, label }) => (
              <Chip
                key={kind}
                onClick={() => addLoad(kind)}
                aria-label={`Agregar ${label.toLowerCase()}`}
              >
                <Plus size={14} aria-hidden="true" /> {label}
              </Chip>
            ))}
          </div>
        </section>
        <section className="inst-section">
          <h2 className="eyebrow">Alimentador y protección</h2>
          <Select
            label="Sistema eléctrico"
            options={SYSTEMS}
            value={input.feeder.system}
            onChange={(event) =>
              updateFeeder({ system: event.target.value as typeof input.feeder.system })
            }
          />
          <div className="inst-fields">
            <NumberField
              label="Factor de potencia (cos φ)"
              value={input.feeder.powerFactor}
              max={1}
              onValueChange={(powerFactor) => updateFeeder({ powerFactor: powerFactor ?? 0 })}
            />
            <NumberField
              label="Longitud del alimentador"
              unit="m"
              value={input.feeder.length}
              min={0}
              onValueChange={(length) => updateFeeder({ length: length ?? NaN })}
            />
          </div>
          <Select
            label="Tipo de conductor"
            options={CONDUCTORS}
            value={input.feeder.conductor}
            onChange={(event) =>
              updateFeeder({ conductor: event.target.value as typeof input.feeder.conductor })
            }
          />
        </section>
      </Card>

      <div className="calculator-visual">
        {demand.ok && (
          <Card className="inst-summary">
            <h2 className="eyebrow">Cuadro de cargas</h2>
            <LoadTable result={demand.values} />
          </Card>
        )}
        {design && design.Id > 0 && (
          <Card className="inst-summary">
            <h2 className="eyebrow">Alimentador y protección</h2>
            <dl className="inst-metrics">
              <div>
                <dt>Corriente nominal (In)</dt>
                <dd>{format(design.In, 2)} A</dd>
              </div>
              <div>
                <dt>Corriente de diseño (Id)</dt>
                <dd>{format(design.Id, 2)} A</dd>
              </div>
              <div>
                <dt>ITM</dt>
                <dd>
                  {design.breaker ? `${design.breaker.poles}P · ${design.breaker.amps} A` : "—"}
                </dd>
              </div>
              <div>
                <dt>Conductor</dt>
                <dd>
                  {design.conductor
                    ? `${format(design.conductor.mm2)} mm² ${design.conductor.type}`
                    : "—"}
                </dd>
                {design.conductor && (
                  <dd className="inst-metric-note">
                    {design.conductor.awg} AWG · Iz {design.conductor.ampacity} A
                  </dd>
                )}
                {design.conductor?.upsizedForDrop && (
                  <dd className="inst-metric-note">Sección aumentada por caída de tensión</dd>
                )}
              </div>
              <div>
                <dt>Caída de tensión (ΔV)</dt>
                <dd>{design.dropPercent === null ? "—" : `${format(design.dropPercent, 2)} %`}</dd>
                {design.dropV !== null && (
                  <dd className="inst-metric-note">{format(design.dropV, 2)} V</dd>
                )}
              </div>
            </dl>
            {design.description && <p className="inst-description">{design.description}</p>}
          </Card>
        )}
        <CalculatorResult
          eyebrow="Comprobaciones / EM.010"
          main={demand.ok ? `${format(demand.values.maxDemandKW)} kW` : "Demanda pendiente"}
          details={
            demand.ok
              ? `Máxima demanda · ${format(demand.values.installedW)} W instalados`
              : "Completa el área techada y los datos de las cargas."
          }
          checks={feeder?.checks ?? []}
          warnings={[...new Set([...demand.warnings, ...(feeder?.warnings ?? [])])]}
          copyText={electricalSummary({ demand, feeder, system: input.feeder.system })}
          copyLabel="Copiar resumen"
        />
      </div>
    </div>
  );
}
