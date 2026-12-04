"use client";

import type { ReactNode } from "react";
import { Check, Eye, FileText, Save } from "@/components/ui/icons";
import { Button, Card } from "@/components/ui";
import {
  formatPen,
  lineAdjustmentPct,
  type FeeQuoteResult,
  type TaxMode,
} from "@/lib/calculators/fees";

interface QuoteSummaryProps {
  result: FeeQuoteResult;
  tax: TaxMode;
  onTaxChange: (tax: TaxMode) => void;
  onSave: () => void;
  onPreview: () => void;
  onContract?: () => void;
  shareActions: ReactNode;
  saving: boolean;
  paymentValid: boolean;
  notice: string;
}

export function QuoteSummary({
  result,
  tax,
  onTaxChange,
  onSave,
  onPreview,
  onContract,
  shareActions,
  saving,
  paymentValid,
  notice,
}: QuoteSummaryProps) {
  const taxHint =
    tax === "igv"
      ? "Incluye IGV 18%. Emite factura con tu RUC."
      : result.retention > 0
        ? "El cliente retiene 8% de Impuesto a la Renta (4.ª categoría) si es agente de retención: recibes " +
          formatPen(result.netReceived)
        : null;

  return (
    <Card className="quote-summary">
      <div className="eyebrow" id="quote-summary-heading" tabIndex={-1}>
        Resumen de honorarios
      </div>
      <div className="summary-lines">
        {result.lines.map((line) => (
          <div className="summary-line" key={line.key}>
            <div>
              <strong>{line.label}</strong>
              <small>{line.detail}</small>
              {line.overridden && lineAdjustmentPct(line) < 0 && (
                <small className="line-discount">
                  Descuento {Math.abs(lineAdjustmentPct(line)).toFixed(1)}% sobre{" "}
                  {formatPen(line.baseAmount)}
                </small>
              )}
            </div>
            <span className="mono">{formatPen(line.amount)}</span>
          </div>
        ))}
      </div>
      <div className="summary-total-row">
        <span>Subtotal</span>
        <strong className="mono">{formatPen(result.subtotal)}</strong>
      </div>
      <div
        className="tax-toggle"
        role="radiogroup"
        aria-label="Tipo de impuesto"
        aria-describedby={taxHint ? "quote-tax-hint" : undefined}
      >
        <button
          className={tax === "igv" ? "active" : ""}
          type="button"
          role="radio"
          aria-checked={tax === "igv"}
          onClick={() => onTaxChange("igv")}
        >
          {tax === "igv" && <Check size={14} aria-hidden="true" />}
          IGV 18%
        </button>
        <button
          className={tax === "rxh" ? "active" : ""}
          type="button"
          role="radio"
          aria-checked={tax === "rxh"}
          onClick={() => onTaxChange("rxh")}
        >
          {tax === "rxh" && <Check size={14} aria-hidden="true" />}
          Recibo por Honorarios
        </button>
      </div>
      {taxHint && (
        <p className="quote-tax-hint" id="quote-tax-hint">
          {taxHint}
        </p>
      )}
      <div className="summary-tax-row">
        <span>{result.taxLabel}</span>
        <span className="mono">{formatPen(result.taxAmount)}</span>
      </div>
      {result.retention > 0 && (
        <div className="summary-tax-row">
          <span>Retención 8% (si aplica)</span>
          <span className="mono">- {formatPen(result.retention)}</span>
        </div>
      )}
      <div className="grand-total">
        <span>TOTAL</span>
        <strong className="mono">{formatPen(result.total)}</strong>
      </div>
      {result.warnings.length > 0 && (
        <div className="quote-warnings">
          {result.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}
      <div className="summary-actions">
        <div className="quote-total-bar">
          <div className="quote-mobile-total">
            <span>Total</span>
            <strong className="mono">{formatPen(result.total)}</strong>
          </div>
          <div className="quote-total-actions">
            <Button
              type="button"
              variant="primary"
              aria-label={saving ? "Guardando…" : "Guardar cotización"}
              onClick={onSave}
              disabled={saving || !paymentValid}
            >
              <Save size={15} aria-hidden="true" />
              {saving ? (
                "Guardando…"
              ) : (
                <>
                  <span className="quote-desktop-save-label">Guardar cotización</span>
                  <span className="quote-mobile-save-label">Guardar</span>
                </>
              )}
            </Button>
            <Button type="button" variant="secondary" onClick={onPreview}>
              <Eye size={15} aria-hidden="true" /> Vista previa
            </Button>
          </div>
          <p className="notice-inline quote-save-notice" role="status">
            {notice}
          </p>
        </div>
        {shareActions}
        <Button
          variant="secondary"
          onClick={onContract}
          disabled={!onContract}
          aria-describedby={!onContract ? "contract-save-hint" : undefined}
        >
          <FileText size={15} /> Contrato
        </Button>
        {!onContract && (
          <p className="notice-inline" id="contract-save-hint">
            Guarda la cotización para generar el contrato
          </p>
        )}
      </div>
    </Card>
  );
}
