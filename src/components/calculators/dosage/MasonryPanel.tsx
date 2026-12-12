import { Card, NumberField } from "@/components/ui";
import {
  BONDS,
  BRICKS,
  calculateMasonry,
  formatDosageNumber as format,
  formatMaterialQuantity,
  masonrySummary,
  type BondId,
  type BrickId,
  type DosageState,
} from "@/lib/calculators/dosage";
import { MORTAR_RATIO_OPTIONS, PillOptions, WasteField } from "./DosageFields";
import { DosageOutput, type DosagePanelProps } from "./DosageOutput";

type MasonryInputs = DosageState["masonry"];

const BRICK_OPTIONS = (Object.keys(BRICKS) as BrickId[]).map((value) => ({
  value,
  label: BRICKS[value].label,
}));
const BOND_IDS = Object.keys(BONDS) as BondId[];

export function MasonryPanel({ input, onChange, onAdd }: DosagePanelProps<MasonryInputs>) {
  const result = calculateMasonry(input);
  const { bricksPerM2, mortarPerM2, mortarVolume, wallThicknessCm } = result.values;
  const brick = BRICKS[input.brick];
  const brickMaterial = result.values.materials[0];
  const bonds = BOND_IDS.map((value) => {
    const { label, thickness } = BONDS[value];
    return { value, label: `${label} (muro de ${brick[thickness]} cm)` };
  });
  const detail = `${brick.label} · ${BONDS[input.bond].label} · mortero ${input.mortarRatio} · desp. ${format(input.wastePercent)} %`;

  function update(patch: Partial<MasonryInputs>) {
    onChange({ ...input, ...patch });
  }

  return (
    <div className="calculator-layout dos-layout">
      <Card className="calculator-inputs dos-inputs">
        <section className="dos-section">
          <h2 className="eyebrow">Ladrillo y aparejo</h2>
          <PillOptions
            label="Tipo de ladrillo"
            options={BRICK_OPTIONS}
            value={input.brick}
            onChange={(value) => update({ brick: value })}
          />
          <PillOptions
            label="Aparejo"
            options={bonds}
            value={input.bond}
            onChange={(bond) => update({ bond })}
          />
        </section>
        <section className="dos-section">
          <h2 className="eyebrow">Metrado</h2>
          <div className="dos-fields">
            <NumberField
              label="Área neta del muro"
              unit="m²"
              hint="Descuenta puertas y ventanas."
              value={input.area}
              onValueChange={(area) => update({ area: area ?? NaN })}
            />
            <NumberField
              label="Junta"
              unit="cm"
              min={1}
              max={1.5}
              value={input.jointCm}
              onValueChange={(jointCm) => update({ jointCm: jointCm ?? NaN })}
            />
          </div>
          <PillOptions
            label="Proporción del mortero"
            options={MORTAR_RATIO_OPTIONS}
            value={input.mortarRatio}
            onChange={(mortarRatio) => update({ mortarRatio })}
          />
          <WasteField
            value={input.wastePercent}
            onChange={(wastePercent) => update({ wastePercent })}
          />
        </section>
      </Card>
      <DosageOutput
        result={result}
        metrics={[
          { label: "Ladrillos por m²", value: `${format(bricksPerM2, 2)} und/m²` },
          { label: "Mortero por m²", value: `${format(mortarPerM2, 4)} m³/m²` },
          { label: "Espesor de muro", value: `${format(wallThicknessCm)} cm` },
          { label: "Mortero con desperdicio", value: `${format(mortarVolume)} m³` },
        ]}
        kind="albanileria"
        label={input.label}
        defaultLabel={`Muro de ladrillo ${brick.label}`}
        placeholder="Muro de fachada, tabique baño…"
        orderDetail={`${format(input.area)} m² · ${detail}`}
        onLabelChange={(label) => update({ label })}
        onAdd={onAdd}
        main={brickMaterial ? `${formatMaterialQuantity(brickMaterial)} und` : "Metrado pendiente"}
        details={result.ok ? detail : "Completa las medidas del muro."}
        copyText={masonrySummary(input, result)}
      />
    </div>
  );
}
