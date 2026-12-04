"use client";

import { Download, FileText } from "@/components/ui/icons";
import { useState } from "react";
import { ShareMenu } from "@/components/ui/ShareMenu";
import { toast } from "@/components/ui";
import type { FeeQuote, StudioProfile } from "@/lib/offline/db";
import type { FeeQuoteResult } from "@/lib/calculators/fees";

export function ShareProposal({
  quote,
  result,
  studio,
  watermark,
  onDownload,
}: {
  quote: FeeQuote;
  result: FeeQuoteResult;
  studio: StudioProfile;
  watermark: boolean;
  onDownload: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const { buildProposalPdf } = await import("@/lib/pdf/export-proposal");
      const pdf = buildProposalPdf(quote, result, { studio, watermark });
      const file = new File([pdf.output("blob")], quote.code + ".pdf", { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Propuesta TRAZZO" });
          return;
        } catch (error) {
          if ((error as Error).name === "AbortError") return;
        }
      }
      pdf.save(file.name);
      toast("PDF descargado. Puedes enviarlo desde Archivos.", "ok");
    } catch {
      toast("No se pudo preparar el PDF.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ShareMenu
        items={[
          {
            label: "Descargar PDF",
            icon: <Download size={15} aria-hidden="true" />,
            onSelect: onDownload,
            disabled: busy,
          },
          {
            label: "Compartir PDF",
            icon: <FileText size={15} aria-hidden="true" />,
            onSelect: () => void share(),
            disabled: busy,
          },
        ]}
      />
      {busy && (
        <span className="sr-only" role="status">
          Preparando PDF…
        </span>
      )}
    </>
  );
}
