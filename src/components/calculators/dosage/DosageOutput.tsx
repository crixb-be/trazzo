import { useId } from "react";
import { Button, Card, Input } from "@/components/ui";
import { Plus } from "@/components/ui/icons";
import {
  DOSAGE_REFERENCE_NOTE,
  MATERIALS,
  ORDER_TEXT_LIMIT,
  createOrderItem,
  formatMaterialQuantity,
  type MaterialLine,
  type OrderItem,
} from "@/lib/calculators/dosage";
import type { CalcResult } from "@/lib/calculators/types";
import { CalculatorResult } from "../CalculatorResult";

export interface DosagePanelProps<T> {
  input: T;
  onChange: (value: T) => void;
  onAdd: (item: OrderItem) => void;
}

export function DosageOutput({
  result,
  metrics,
  kind,
  label,
  defaultLabel,
  placeholder,
  orderDetail,
  steelKg,
  onLabelChange,
  onAdd,
  main,
  details,
  copyText,
}: {
  result: CalcResult<{ materials: MaterialLine[] }>;
  metrics: readonly { label: string; value: string }[];
  kind: OrderItem["kind"];
  label: string;
  defaultLabel: string;
  placeholder: string;
  orderDetail: string;
  steelKg?: number;
  onLabelChange: (label: string) => void;
  onAdd: (item: OrderItem) => void;
  main: string;
  details: string;
  copyText: string;
}) {
  const labelId = useId();

  return (
    <div className="calculator-visual">
      <Card className="dos-summary">
        <h2 className="eyebrow">Metrado de materiales</h2>
        {result.ok && (
          <dl className="dos-metrics">
            {metrics.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            {result.values.materials.map((line) => {
              const { label, unit } = MATERIALS[line.key];
              return (
                <div key={line.key}>
                  <dt>{label}</dt>
                  <dd>
                    {formatMaterialQuantity(line)} {unit}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        <div className="field">
          <label htmlFor={labelId}>Nombre de la partida</label>
          <Input
            id={labelId}
            placeholder={placeholder}
            value={label}
            maxLength={ORDER_TEXT_LIMIT}
            onChange={(event) => onLabelChange(event.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={!result.ok}
          onClick={() => {
            onAdd(
              createOrderItem(
                kind,
                label.trim() || defaultLabel,
                orderDetail,
                result.values.materials,
                steelKg,
              ),
            );
            onLabelChange("");
          }}
        >
          <Plus size={16} aria-hidden="true" /> Agregar a la lista de pedido
        </Button>
      </Card>
      <CalculatorResult
        eyebrow="Dosificación / referencial"
        main={main}
        details={details}
        checks={[]}
        warnings={result.warnings.filter((warning) => warning !== DOSAGE_REFERENCE_NOTE)}
        copyText={copyText}
        copyLabel="Copiar resumen"
        disclaimer={DOSAGE_REFERENCE_NOTE}
      />
    </div>
  );
}
