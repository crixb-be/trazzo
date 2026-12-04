import { Check, ChevronDown } from "@/components/ui/icons";
import { useId, type ReactNode } from "react";

export const QUOTE_STEPS = [
  "Proyecto",
  "Alcance",
  "Tarifas",
  "Entregables",
  "Pago",
  "Cronograma",
  "Condiciones",
] as const;

export function QuoteStep({
  index,
  active,
  summary,
  complete,
  onToggle,
  onContinue,
  children,
}: {
  index: number;
  active: boolean;
  summary: string;
  complete: boolean;
  onToggle: () => void;
  onContinue: () => void;
  children: ReactNode;
}) {
  const panelId = useId();
  const label = QUOTE_STEPS[index];
  return (
    <div className="quote-step">
      <h2 className="quote-step-heading">
        <button
          className="quote-step-trigger"
          type="button"
          aria-expanded={active}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span className="quote-step-number mono">{index + 1}</span>
          <span className="quote-step-copy">
            <strong>{label}</strong>
            <span className="quote-step-summary">{summary}</span>
            {complete && <span className="sr-only">Completo</span>}
          </span>
          {complete && <Check className="quote-step-check" size={16} aria-hidden="true" />}
          <ChevronDown className="quote-step-chevron" size={16} aria-hidden="true" />
        </button>
      </h2>
      <section
        className="quote-step-panel"
        id={panelId}
        hidden={!active}
        aria-label={"Paso: " + label}
      >
        {active && (
          <>
            <p className="sr-only">
              Paso {index + 1} de {QUOTE_STEPS.length}
            </p>
            {children}
            <div className="quote-step-actions">
              {index + 1 < QUOTE_STEPS.length ? (
                <button className="btn btn-secondary btn-sm" type="button" onClick={onContinue}>
                  Continuar
                </button>
              ) : (
                <a className="btn btn-secondary btn-sm" href="#quote-summary-heading">
                  Ver resumen
                </a>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
