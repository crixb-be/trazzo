"use client";

import { useState, type FormEvent } from "react";
import { Button, Input, toast } from "@/components/ui";
import { Download, FileText, X } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { calculateFeeQuote } from "@/lib/calculators/fees";
import { defaultContractTerms } from "@/lib/offline/contract-terms";
import type { ContractTerms, FeeQuote, StudioProfile } from "@/lib/offline/db";
import { saveFeeQuoteContract } from "@/lib/offline/fee-quotes";
import { sharePdf } from "@/lib/pdf/share-pdf";

export function ContractDialog({
  quote,
  studio,
  clientAddress,
  watermark,
  hasUnsavedChanges,
  onClose,
  onSaved,
}: {
  quote: FeeQuote;
  studio: StudioProfile;
  clientAddress?: string;
  watermark: boolean;
  hasUnsavedChanges: boolean;
  onClose: () => void;
  onSaved: (previous: FeeQuote, saved: FeeQuote) => void;
}) {
  const [terms, setTerms] = useState<ContractTerms>(() => ({
    ...defaultContractTerms(quote, studio, clientAddress),
    ...quote.contract,
  }));
  const [busy, setBusy] = useState(false);

  function update<K extends keyof ContractTerms>(key: K, value: ContractTerms[K]) {
    setTerms((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const share = submitter instanceof HTMLButtonElement && submitter.value === "share";
    setBusy(true);
    try {
      const { buildContractPdf, contractPdfFilename } = await import("@/lib/pdf/export-contract");
      const date = new Date();
      const contract = {
        ...terms,
        clientAddress: terms.clientAddress.trim(),
        professionalAddress: terms.professionalAddress.trim(),
        professionalDocument: terms.professionalDocument.trim(),
        city: terms.city.trim() || defaultContractTerms(quote).city,
        generatedAt: date.toISOString(),
      };
      const pdf = buildContractPdf({ ...quote, contract }, calculateFeeQuote(quote.input), {
        date,
        studio,
        watermark,
      });
      const saved = await saveFeeQuoteContract(quote, contract);
      onSaved(quote, saved);

      const filename = contractPdfFilename(saved);
      if (share) {
        if ((await sharePdf(pdf, filename, "Contrato de locación de servicios")) === "downloaded") {
          toast("PDF descargado. Puedes enviarlo desde Archivos.", "ok");
        }
      } else {
        pdf.save(filename);
      }
    } catch {
      toast("No se pudo generar el contrato. Revisa la cotización y vuelve a intentar.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      className="contract-modal"
      title="Contrato de locación de servicios"
      description="Modelo referencial. Revísalo con un abogado antes de firmar."
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <button
        className="icon-btn close"
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        disabled={busy}
      >
        <X size={18} aria-hidden="true" />
      </button>
      <p className="small">
        {quote.code} · {quote.projectName}
      </p>
      {hasUnsavedChanges && (
        <p className="small">El contrato usa la última versión guardada de esta cotización.</p>
      )}
      {watermark && <p className="small">El plan Gratis genera el contrato con marca de agua.</p>}
      <form onSubmit={submit} aria-busy={busy}>
        <fieldset className="form-grid two-columns contract-fields" disabled={busy}>
          <label className="field contract-field-wide">
            Domicilio del cliente
            <Input
              data-initial-focus
              value={terms.clientAddress}
              onChange={(event) => update("clientAddress", event.target.value)}
            />
          </label>
          <label className="field contract-field-wide">
            Domicilio del proyectista
            <Input
              value={terms.professionalAddress}
              onChange={(event) => update("professionalAddress", event.target.value)}
            />
          </label>
          <label className="field">
            DNI del proyectista
            <Input
              inputMode="numeric"
              pattern="[0-9]{8}"
              maxLength={8}
              title="Ingresa los 8 dígitos del DNI."
              value={terms.professionalDocument}
              onChange={(event) => update("professionalDocument", event.target.value)}
            />
          </label>
          <label className="field">
            Fecha de inicio
            <Input
              type="date"
              value={terms.startDate}
              onChange={(event) => update("startDate", event.target.value)}
            />
          </label>
          <label className="field">
            Revisiones incluidas por etapa
            <Input
              type="number"
              min={0}
              required
              value={Number.isNaN(terms.revisionsIncluded) ? "" : terms.revisionsIncluded}
              onChange={(event) => update("revisionsIncluded", event.target.valueAsNumber)}
            />
          </label>
          <label className="field">
            Días hábiles para aprobar
            <Input
              type="number"
              min={1}
              required
              value={Number.isNaN(terms.approvalDays) ? "" : terms.approvalDays}
              onChange={(event) => update("approvalDays", event.target.valueAsNumber)}
            />
          </label>
          <label className="field contract-field-wide">
            Ciudad (jurisdicción)
            <Input
              value={terms.city}
              required
              onChange={(event) => update("city", event.target.value)}
            />
          </label>
        </fieldset>
        <div className="inline-actions">
          <Button type="submit" variant="primary" disabled={busy}>
            <Download size={15} aria-hidden="true" /> Descargar contrato PDF
          </Button>
          <Button type="submit" value="share" disabled={busy}>
            <FileText size={15} aria-hidden="true" /> Compartir
          </Button>
        </div>
      </form>
      {busy && (
        <span className="sr-only" role="status">
          Preparando contrato PDF…
        </span>
      )}
    </Modal>
  );
}
