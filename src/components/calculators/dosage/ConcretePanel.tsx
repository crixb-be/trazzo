import { Card, NumberField } from "@/components/ui";
import {
  CONCRETE_STRENGTHS,
  calculateConcrete,
  concreteSummary,
  formatDosageNumber as format,
  type DosageState,
} from "@/lib/calculators/dosage";
import { PillOptions, WasteField } from "./DosageFields";
import { DosageOutput, type DosagePanelProps } from "./DosageOutput";

type ConcreteInputs = DosageState["concrete"];

const STRENGTHS = CONCRETE_STRENGTHS.map((value) => ({ value, label: String(value) }));
const MODES = [
  { value: "volumen", label: "Volumen m³" },
  { value: "dimensiones", label: "Dimensiones L×A×H" },
] as const;
const DIMENSIONS = [
  { key: "length", label: "Largo" },
  { key: "width", label: "Ancho" },
  { key: "height", label: "Altura" },
] as const;

export function ConcretePanel({ input, onChange, onAdd }: DosagePanelProps<ConcreteInputs>) {
  const result = calculateConcrete(input);
  const { netVolume, grossVolume, mix } = result.values;
  const title = `Concreto f'c ${input.fc}`;
  const detail = `f'c ${input.fc} kg/cm² (${mix?.proportion}) · desp. ${format(input.wastePercent)} %`;

  function update(patch: Partial<ConcreteInputs>) {
    onChange({ ...input, ...patch });
  }

  return (
    <div className="calculator-layout dos-layout">
      <Card className="calculator-inputs dos-inputs">
        <section className="dos-section">
          <h2 className="eyebrow">Mezcla de concreto</h2>
          <PillOptions
            label="Resistencia f'c (kg/cm²)"
            options={STRENGTHS}
            value={input.fc}
            onChange={(fc) => update({ fc })}
          />
        </section>
        <section className="dos-section">
          <h2 className="eyebrow">Metrado</h2>
          <PillOptions
            segmented
            label="Forma de ingreso"
            options={MODES}
            value={input.mode}
            onChange={(mode) => update({ mode })}
          />
          {input.mode === "volumen" ? (
            <NumberField
              label="Volumen neto"
              unit="m³"
              value={input.volume}
              onValueChange={(volume) => update({ volume: volume ?? NaN })}
            />
          ) : (
            <div className="dos-fields">
              {DIMENSIONS.map(({ key, label }) => (
                <NumberField
                  key={key}
                  label={label}
                  unit="m"
                  value={input[key]}
                  onValueChange={(value) => update({ [key]: value ?? NaN })}
                />
              ))}
              <NumberField
                label="Elementos iguales"
                hint="Por ejemplo, 8 zapatas."
                min={1}
                value={input.elements}
                onValueChange={(elements) => update({ elements: elements ?? NaN })}
              />
            </div>
          )}
          <WasteField
            value={input.wastePercent}
            onChange={(wastePercent) => update({ wastePercent })}
          />
        </section>
      </Card>
      <DosageOutput
        result={result}
        metrics={[
          { label: "Proporción cemento : arena : piedra", value: mix?.proportion ?? "—" },
          { label: "Volumen neto", value: `${format(netVolume)} m³` },
          { label: "Volumen con desperdicio", value: `${format(grossVolume)} m³` },
        ]}
        kind="concreto"
        label={input.label}
        defaultLabel={title}
        placeholder="Zapatas, columnas…"
        orderDetail={`${format(netVolume)} m³ · ${detail}`}
        onLabelChange={(label) => update({ label })}
        onAdd={onAdd}
        main={result.ok ? `${format(grossVolume)} m³` : "Volumen pendiente"}
        details={result.ok ? detail : "Completa los datos de la mezcla de concreto."}
        copyText={concreteSummary(input, result)}
      />
    </div>
  );
}
