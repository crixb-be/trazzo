import { Card, NumberField } from "@/components/ui";
import {
  calculateMortar,
  mortarSummary,
  formatDosageNumber as format,
  type DosageState,
} from "@/lib/calculators/dosage";
import { MORTAR_RATIO_OPTIONS, PillOptions, WasteField } from "./DosageFields";
import { DosageOutput, type DosagePanelProps } from "./DosageOutput";

type MortarInputs = DosageState["mortar"];

const USES = [
  { value: "tarrajeo", label: "Tarrajeo" },
  { value: "asentado", label: "Asentado" },
] as const;
const MODES = [
  { value: "area", label: "Área × espesor" },
  { value: "volumen", label: "Volumen m³" },
] as const;

export function MortarPanel({ input, onChange, onAdd }: DosagePanelProps<MortarInputs>) {
  const result = calculateMortar(input);
  const { netVolume, grossVolume } = result.values;
  const title = `Mortero para ${input.use} ${input.ratio}`;
  const detail = `${title} · desp. ${format(input.wastePercent)} %`;

  function update(patch: Partial<MortarInputs>) {
    onChange({ ...input, ...patch });
  }

  return (
    <div className="calculator-layout dos-layout">
      <Card className="calculator-inputs dos-inputs">
        <section className="dos-section">
          <h2 className="eyebrow">Mezcla de mortero</h2>
          <PillOptions
            segmented
            label="Uso del mortero"
            options={USES}
            value={input.use}
            onChange={(use) => update({ use })}
          />
          <PillOptions
            label="Proporción cemento : arena"
            options={MORTAR_RATIO_OPTIONS}
            value={input.ratio}
            onChange={(ratio) => update({ ratio })}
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
          {input.mode === "area" ? (
            <div className="dos-fields">
              <NumberField
                label="Área"
                unit="m²"
                value={input.area}
                onValueChange={(area) => update({ area: area ?? NaN })}
              />
              <NumberField
                label="Espesor"
                unit="cm"
                value={input.thicknessCm}
                onValueChange={(thicknessCm) => update({ thicknessCm: thicknessCm ?? NaN })}
              />
            </div>
          ) : (
            <NumberField
              label="Volumen neto"
              unit="m³"
              value={input.volume}
              onValueChange={(volume) => update({ volume: volume ?? NaN })}
            />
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
          { label: "Volumen neto", value: `${format(netVolume)} m³` },
          { label: "Volumen con desperdicio", value: `${format(grossVolume)} m³` },
        ]}
        kind="mortero"
        label={input.label}
        defaultLabel={title}
        placeholder="Tarrajeo baño, asentado de muros…"
        orderDetail={`${format(netVolume)} m³ · ${detail}`}
        onLabelChange={(label) => update({ label })}
        onAdd={onAdd}
        main={result.ok ? `${format(grossVolume)} m³` : "Volumen pendiente"}
        details={result.ok ? detail : "Completa los datos del mortero."}
        copyText={mortarSummary(input, result)}
      />
    </div>
  );
}
