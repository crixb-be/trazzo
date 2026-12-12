import { Badge, Button, Card, NumberField, Select } from "@/components/ui";
import { Minus, Plus } from "@/components/ui/icons";
import {
  APARTMENT_DEMAND_ROWS,
  FIXTURE_REFS,
  HUNTER_FIXTURES,
  STORAGE_FREEBOARD_M,
  STORAGE_FREEBOARD_NOTE,
  dailyDemand,
  formatInstallationNumber as format,
  hunterFlow,
  pumpFlow,
  sanitarySummary,
  storageDesign,
  type FixtureId,
  type InstallationsState,
  type ReservoirDimensions,
} from "@/lib/calculators/installations";
import { CalculatorResult } from "../CalculatorResult";

type SanitaryInputs = InstallationsState["sanitary"];

const BUILDINGS = [
  { value: "unifamiliar", label: "Vivienda unifamiliar" },
  { value: "multifamiliar", label: "Vivienda multifamiliar" },
  { value: "oficinas", label: "Oficinas" },
  { value: "comercio", label: "Comercio de mercancías secas" },
  { value: "restaurante", label: "Restaurante" },
];

const STORAGE_SYSTEMS = [
  { value: "cisterna-tanque", label: "Cisterna y tanque elevado" },
  { value: "solo-cisterna", label: "Solo cisterna (bombeo directo)" },
  { value: "solo-tanque", label: "Solo tanque elevado" },
];

function ReservoirMetric({
  label,
  liters,
  m3,
  dimensions,
  commercialLiters,
}: {
  label: string;
  liters: number;
  m3: number;
  dimensions: ReservoirDimensions;
  commercialLiters?: number | null;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {format(liters)} L · {format(m3)} m³
      </dd>
      <dd className="inst-metric-note">
        {format(dimensions.length)} × {format(dimensions.width)} × {format(dimensions.usefulHeight)}{" "}
        m útiles (L × A × H)
      </dd>
      <dd className="inst-metric-note">Altura total {format(dimensions.totalHeight)} m</dd>
      {commercialLiters !== undefined && (
        <dd className="inst-metric-note">
          {commercialLiters === null
            ? "Módulos/tanque de concreto"
            : `Prefabricado de ${format(commercialLiters)} L`}
        </dd>
      )}
    </div>
  );
}

export function SanitaryPanel({
  input,
  onChange,
}: {
  input: SanitaryInputs;
  onChange: (value: SanitaryInputs) => void;
}) {
  const { building, storage: storageOptions, hunter: hunterInput } = input;
  const demand = dailyDemand(building);
  const storage = demand.ok ? storageDesign(demand.values.dailyLiters, storageOptions) : undefined;
  const hunter = hunterFlow(hunterInput);
  const pump =
    storage?.ok && storageOptions.system === "cisterna-tanque" && hunter.values.flowLps > 0
      ? pumpFlow(hunter.values.flowLps, storage.values.tankLiters)
      : undefined;
  const reservoir = storage?.values;
  const { pipe, headLoss, totalUH, flowLps, column } = hunter.values;
  const results = [demand, storage, hunter, pump];

  function updateBuilding(patch: Partial<SanitaryInputs["building"]>) {
    onChange({ ...input, building: { ...building, ...patch } });
  }

  function updateStorage(patch: Partial<SanitaryInputs["storage"]>) {
    onChange({ ...input, storage: { ...storageOptions, ...patch } });
  }

  function updateHunter(patch: Partial<SanitaryInputs["hunter"]>) {
    onChange({ ...input, hunter: { ...hunterInput, ...patch } });
  }

  function changeCount(id: FixtureId, count: number) {
    const counts = { ...hunterInput.counts };
    if (count === 0) delete counts[id];
    else counts[id] = count;
    updateHunter({ counts });
  }

  return (
    <div className="calculator-layout inst-layout">
      <Card className="calculator-inputs inst-inputs">
        <section className="inst-section">
          <h2 className="eyebrow">01 · Dotación</h2>
          <Select
            label="Tipo de edificación"
            value={building.kind}
            options={BUILDINGS}
            onChange={(event) =>
              updateBuilding({ kind: event.target.value as typeof building.kind })
            }
          />
          {building.kind === "unifamiliar" && (
            <NumberField
              label="Área del lote"
              unit="m²"
              value={building.lotArea}
              onValueChange={(lotArea) => updateBuilding({ lotArea: lotArea ?? 0 })}
            />
          )}
          {building.kind === "multifamiliar" && (
            <div className="inst-fields">
              {APARTMENT_DEMAND_ROWS.map(([key, rate]) => {
                const bedrooms = Number(key.slice(-1));
                return (
                  <NumberField
                    key={key}
                    label={`Dptos. de ${bedrooms} ${bedrooms === 1 ? "dormitorio" : "dormitorios"}`}
                    value={building.units[key]}
                    hint={`${format(rate)} L/d por dpto.`}
                    min={0}
                    onValueChange={(value) =>
                      updateBuilding({ units: { ...building.units, [key]: value ?? 0 } })
                    }
                  />
                );
              })}
            </div>
          )}
          {(building.kind === "oficinas" || building.kind === "comercio") && (
            <NumberField
              label="Área útil"
              unit="m²"
              value={building.usefulArea}
              onValueChange={(usefulArea) => updateBuilding({ usefulArea: usefulArea ?? 0 })}
            />
          )}
          {building.kind === "restaurante" && (
            <NumberField
              label="Área del comedor"
              unit="m²"
              value={building.diningArea}
              onValueChange={(diningArea) => updateBuilding({ diningArea: diningArea ?? 0 })}
            />
          )}
        </section>

        <section className="inst-section">
          <h2 className="eyebrow">02 · Almacenamiento</h2>
          <Select
            label="Sistema de almacenamiento"
            value={storageOptions.system}
            options={STORAGE_SYSTEMS}
            onChange={(event) =>
              updateStorage({ system: event.target.value as typeof storageOptions.system })
            }
          />
          <div className="inst-fields">
            {storageOptions.system !== "solo-tanque" && (
              <NumberField
                label="Altura útil de la cisterna"
                unit="m"
                value={storageOptions.cisternUsefulHeight}
                onValueChange={(height) => updateStorage({ cisternUsefulHeight: height ?? 0 })}
              />
            )}
            {storageOptions.system !== "solo-cisterna" && (
              <NumberField
                label="Altura útil del tanque"
                unit="m"
                value={storageOptions.tankUsefulHeight}
                onValueChange={(height) => updateStorage({ tankUsefulHeight: height ?? 0 })}
              />
            )}
          </div>
          <NumberField
            label="Reserva contra incendio"
            unit="L"
            min={0}
            value={storageOptions.fireReserveLiters}
            onValueChange={(fireReserveLiters) =>
              updateStorage({ fireReserveLiters: fireReserveLiters ?? 0 })
            }
          />
        </section>

        <section className="inst-section">
          <h2 className="eyebrow">03 · Unidades Hunter</h2>
          <div className="segmented inst-use" role="group" aria-label="Uso de los aparatos">
            {(["privado", "publico"] as const).map((use) => (
              <button
                key={use}
                type="button"
                className={hunterInput.use === use ? "active" : ""}
                aria-pressed={hunterInput.use === use}
                onClick={() => updateHunter({ use })}
              >
                {use === "privado" ? "Uso privado" : "Uso público"}
              </button>
            ))}
          </div>
          <ul className="inst-fixtures">
            {HUNTER_FIXTURES.map((fixture) => {
              const uh = fixture[hunterInput.use];
              if (uh === null) return null;
              const count = hunterInput.counts[fixture.id] ?? 0;
              return (
                <li key={fixture.id} className="inst-fixture">
                  <span>
                    {fixture.label} <Badge>{uh} UH</Badge>
                  </span>
                  <div className="inst-counter">
                    <Button
                      type="button"
                      size="sm"
                      className="inst-icon-button"
                      aria-label={`Quitar: ${fixture.label}`}
                      disabled={count === 0}
                      onClick={() => changeCount(fixture.id, count - 1)}
                    >
                      <Minus size={15} aria-hidden="true" />
                    </Button>
                    <output aria-label={`Cantidad: ${fixture.label}`}>{format(count, 0)}</output>
                    <Button
                      type="button"
                      size="sm"
                      className="inst-icon-button"
                      aria-label={`Agregar: ${fixture.label}`}
                      disabled={count >= Number.MAX_SAFE_INTEGER}
                      onClick={() => changeCount(fixture.id, count + 1)}
                    >
                      <Plus size={15} aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="muted small">{FIXTURE_REFS[hunterInput.use]}</p>
          <NumberField
            label="Longitud de la tubería (opcional)"
            unit="m"
            value={hunterInput.length ?? null}
            min={0}
            hint="Para estimar la pérdida de carga por fricción."
            onValueChange={(length, empty) =>
              updateHunter({ length: empty ? undefined : (length ?? NaN) })
            }
          />
        </section>
      </Card>

      <div className="calculator-visual">
        <Card className="water-summary inst-summary">
          <h2 className="eyebrow">Resumen sanitario</h2>
          <dl className="inst-metrics">
            <div>
              <dt>Dotación diaria</dt>
              <dd>
                {demand.ok
                  ? `${format(demand.values.dailyLiters)} L/d · ${format(demand.values.dailyM3)} m³/d`
                  : "—"}
              </dd>
              {demand.ok && (
                <dd className="inst-metric-note">
                  {demand.values.basis} · {demand.values.ref}
                </dd>
              )}
            </div>
            {reservoir?.cisternDimensions && (
              <ReservoirMetric
                label="Cisterna"
                liters={reservoir.cisternLiters}
                m3={reservoir.cisternM3}
                dimensions={reservoir.cisternDimensions}
              />
            )}
            {reservoir?.tankDimensions && (
              <ReservoirMetric
                label="Tanque elevado"
                liters={reservoir.tankLiters}
                m3={reservoir.tankM3}
                dimensions={reservoir.tankDimensions}
                commercialLiters={reservoir.commercialTankLiters}
              />
            )}
            {reservoir?.fireReserveDestination && (
              <div>
                <dt>Reserva contra incendio</dt>
                <dd>{format(reservoir.fireReserveLiters)} L</dd>
                <dd className="inst-metric-note">
                  Incluida en{" "}
                  {reservoir.fireReserveDestination === "cisterna" ? "la cisterna" : "el tanque"}
                </dd>
              </div>
            )}
            <div>
              <dt>Unidades Hunter</dt>
              <dd>{format(totalUH, 0)} UH</dd>
            </div>
            <div>
              <dt>Gasto probable</dt>
              <dd>{flowLps > 0 ? `${format(flowLps)} L/s` : "—"}</dd>
              {flowLps > 0 && (
                <dd className="inst-metric-note">
                  Columna {column === "valvula" ? "válvula" : "tanque"} · {hunter.values.ref}
                </dd>
              )}
            </div>
            <div>
              <dt>Diámetro mínimo sugerido</dt>
              <dd>{pipe ? `${pipe.nominal} · DN ${pipe.mm} mm` : "—"}</dd>
              {pipe && (
                <dd className="inst-metric-note">
                  PVC SAP Clase 10 · DI {format(pipe.innerDiameterMm)} mm · {pipe.ref}
                </dd>
              )}
            </div>
            {headLoss && (
              <div>
                <dt>Pérdida de carga</dt>
                <dd>{format(headLoss.meters)} m</dd>
                <dd className="inst-metric-note">
                  S = {format(headLoss.slope, 5)} m/m · {headLoss.ref}
                </dd>
              </div>
            )}
            {pump?.ok && (
              <div>
                <dt>Caudal de bombeo</dt>
                <dd>{format(pump.values.flowLps)} L/s</dd>
                <dd className="inst-metric-note">
                  Llenado del tanque en ≤ 2 h · {pump.values.ref}
                </dd>
              </div>
            )}
          </dl>
          {storage?.ok && (
            <p className="muted small">
              Borde libre de {format(STORAGE_FREEBOARD_M)} m ({STORAGE_FREEBOARD_NOTE}).
            </p>
          )}
        </Card>
        <CalculatorResult
          eyebrow="Comprobaciones / IS.010"
          main={demand.ok ? `${format(demand.values.dailyLiters)} L/d` : "Dotación pendiente"}
          details={
            flowLps > 0
              ? `${format(totalUH, 0)} UH · ${format(flowLps)} L/s`
              : "Agrega aparatos para calcular el gasto probable."
          }
          checks={results.flatMap((result) => result?.checks ?? [])}
          warnings={[...new Set(results.flatMap((result) => result?.warnings ?? []))]}
          copyText={sanitarySummary({ demand, storage, hunter, pump })}
          copyLabel="Copiar resumen"
        />
      </div>
    </div>
  );
}
