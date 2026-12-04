import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import type { ReactNode } from "react";
export const QUOTE_STEPS = [
  "Proyecto",
  "Alcance",
  "Tarifas",
  "Entregables",
  "Pago",
  "Cronograma",
  "Condiciones",
];
export function QuoteStep({
  active,
  label,
  children,
}: {
  active: boolean;
  label: string;
  children: ReactNode;
}) {
  return active ? <section aria-label={"Paso: " + label}>{children}</section> : null;
}
export function QuoteStepsNav({
  step,
  onSelect,
  total,
}: {
  step: number;
  onSelect: (step: number) => void;
  total: string;
}) {
  const position = step + 1;
  const count = QUOTE_STEPS.length;
  const label = "Paso " + position + " de " + count + " · " + QUOTE_STEPS[step];
  return (
    <nav aria-label="Pasos de honorarios" className="quote-steps quote-total-fixed">
      <div className="quote-progress-copy">
        <span aria-live="polite">{label}</span>
        <strong className="mono">Total: {total}</strong>
      </div>
      <div className="quote-step-controls">
        <button
          className="btn btn-sm"
          type="button"
          disabled={step === 0}
          onClick={() => onSelect(step - 1)}
          aria-label="Anterior"
        >
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        <button
          className="btn btn-sm"
          type="button"
          disabled={position === count}
          onClick={() => onSelect(step + 1)}
          aria-label="Siguiente"
        >
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
      <progress
        className="quote-progress"
        role="progressbar"
        aria-label="Avance de la cotización"
        aria-valuemin={0}
        aria-valuenow={position}
        aria-valuemax={count}
        aria-valuetext={label}
        value={position}
        max={count}
      />
    </nav>
  );
}
