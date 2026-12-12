import { Card, NumberField } from "@/components/ui";
import {
  STEEL_BAR_IDS,
  STEEL_BARS,
  calculateSteel,
  formatDosageNumber as format,
  steelSummary,
  type DosageState,
} from "@/lib/calculators/dosage";
import { PillOptions, WasteField } from "./DosageFields";
import { DosageOutput, type DosagePanelProps } from "./DosageOutput";

type SteelInputs = DosageState["steel"];

const DIAMETERS = STEEL_BAR_IDS.map((value) => ({ value, label: STEEL_BARS[value].diameter }));

export function SteelPanel({ input, onChange, onAdd }: DosagePanelProps<SteelInputs>) {
  const result = calculateSteel(input);
  const {
    bars,
    barsByLength,
    barsByCut,
    piecesPerBar,
    totalLength,
    lengthWithWaste,
    weightKg,
    offcutLength,
    governing,
    kgPerM,
  } = result.values;
  // Si gobierna el despiece, la longitud con desperdicio no define las varillas: se oculta
  // para no sugerir que basta con dividirla entre 9 m.
  const cutGoverns = barsByCut !== null && barsByCut >= barsByLength;
  const { diameter, mm } = STEEL_BARS[input.bar];

  function update(patch: Partial<SteelInputs>) {
    onChange({ ...input, ...patch });
  }

  return (
    <div className="calculator-layout dos-layout">
      <Card className="calculator-inputs dos-inputs">
        <section className="dos-section">
          <h2 className="eyebrow">Acero corrugado</h2>
          <PillOptions
            label="Diámetro de varilla"
            options={DIAMETERS}
            value={input.bar}
            onChange={(bar) => update({ bar })}
          />
          <p className="small muted">{format(mm, 2)} mm · Varillas comerciales de 9 m</p>
        </section>
        <section className="dos-section">
          <h2 className="eyebrow">Despiece</h2>
          <div className="dos-fields">
            <NumberField
              label="Longitud por pieza"
              unit="m"
              value={input.pieceLength}
              onValueChange={(pieceLength) => update({ pieceLength: pieceLength ?? NaN })}
            />
            <NumberField
              label="Cantidad de piezas"
              min={1}
              value={input.pieces}
              onValueChange={(pieces) => update({ pieces: pieces ?? NaN })}
            />
          </div>
          <WasteField
            value={input.wastePercent}
            onChange={(wastePercent) => update({ wastePercent })}
          />
        </section>
      </Card>
      <DosageOutput
        result={result}
        metrics={[
          { label: "Longitud total", value: `${format(totalLength)} m` },
          cutGoverns && piecesPerBar !== null
            ? {
                label: "Piezas por varilla de 9 m",
                value: `${format(piecesPerBar, 0)} ${piecesPerBar === 1 ? "pieza" : "piezas"}`,
              }
            : {
                label: "Longitud con desperdicio (gobierna)",
                value: `${format(lengthWithWaste)} m`,
              },
          { label: "Peso del pedido", value: `${format(weightKg, 1)} kg` },
          { label: "Peso por metro", value: `${format(kgPerM, 2)} kg/m` },
          { label: "Retazo", value: `${format(offcutLength)} m` },
        ]}
        kind="acero"
        label={input.label}
        defaultLabel={`Acero corrugado ${diameter}`}
        placeholder="Refuerzo de vigas, columnas…"
        orderDetail={`${format(input.pieces, 0)} piezas de ${format(input.pieceLength)} m · Ø ${diameter} · desp. ${format(input.wastePercent)} %`}
        steelKg={weightKg}
        onLabelChange={(label) => update({ label })}
        onAdd={onAdd}
        main={
          result.ok
            ? `${format(bars, 0)} ${bars === 1 ? "varilla" : "varillas"} de 9 m`
            : "Despiece pendiente"
        }
        details={result.ok ? governing : "Completa la longitud y la cantidad de piezas."}
        copyText={steelSummary(input, result)}
      />
    </div>
  );
}
