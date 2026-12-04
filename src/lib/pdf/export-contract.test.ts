import { describe, expect, it } from "vitest";
import {
  calculateFeeQuote,
  createDefaultFeeInput,
  defaultDeliverables,
  defaultSchedule,
  formatPen,
  paymentAmounts,
} from "@/lib/calculators/fees";
import { defaultContractTerms } from "@/lib/offline/contract-terms";
import type { FeeQuote } from "@/lib/offline/db";
import { DEFAULT_STUDIO_PROFILE } from "@/lib/offline/profile";
import { buildContractPdf, contractPdfFilename } from "./export-contract";

const studio = {
  ...DEFAULT_STUDIO_PROFILE,
  studioName: "Estudio Norte",
  fullName: "Lucía Ramos",
  capNumber: "12345",
  ruc: "20123456789",
};
const date = new Date("2026-12-04T15:00:00Z");

function sampleQuote(tax: "igv" | "rxh"): FeeQuote {
  const input = { ...createDefaultFeeInput(), areaM2: 150, tax };
  const result = calculateFeeQuote(input);
  const location = "Cayma";
  return {
    id: "quote-1",
    code: "COT-2026-007",
    projectName: "Casa Los Álamos",
    clientName: "Ana Pérez",
    clientDocument: "10456789",
    location,
    input,
    deliverables: defaultDeliverables(input),
    schedule: defaultSchedule(input),
    payment: {
      presetId: "custom",
      installments: [
        { label: "Adelanto", pct: 40 },
        { label: "Entrega final", pct: 60 },
      ],
    },
    conditions: ["Entrega del expediente en PDF.", "La impresión se coordina por escrito."],
    totals: { subtotal: result.subtotal, taxAmount: result.taxAmount, total: result.total },
    createdAt: "",
    updatedAt: "",
    syncState: "local",
    contract: {
      ...defaultContractTerms({ location }),
      city: "Arequipa",
      clientAddress: "Av. Los Pinos 120",
      professionalAddress: "Calle Mercaderes 300",
      professionalDocument: "11223344",
      startDate: "2027-01-04",
      approvalDays: 7,
      revisionsIncluded: 3,
    },
  };
}

// jsPDF writes each wrapped line in a separate PDF text operation.
function pdfText(output: string): string {
  return [...output.matchAll(/^\((.*)\) Tj$/gm)].map((match) => match[1]).join(" ");
}

describe("contract PDF", () => {
  it("prints the parties, project, clauses, IGV and payment schedule", () => {
    const quote = sampleQuote("igv");
    const result = calculateFeeQuote(quote.input);
    const pdf = buildContractPdf(quote, result, { studio, date, watermark: false });
    const text = pdfText(pdf.output());

    for (const line of [
      "CONTRATO DE LOCACIÓN DE SERVICIOS PROFESIONALES DE ARQUITECTURA",
      "EL COMITENTE: Ana Pérez",
      "EL LOCADOR: Arq. Lucía Ramos",
      "DNI/RUC 10456789",
      "DNI 11223344",
      "N° CAP 12345",
      "RUC del estudio 20123456789",
      "Av. Los Pinos 120",
      "Calle Mercaderes 300",
      "Casa Los Álamos",
      "Vivienda Unifamiliar",
      "150.00 m²",
      "PRIMERA. OBJETO",
      "SEGUNDA. ALCANCE Y ENTREGABLES",
      "TERCERA. PLAZO",
      "CUARTA. HONORARIOS",
      "QUINTA. FORMA DE PAGO",
      "SEXTA. OBLIGACIONES DE EL LOCADOR",
      "SÉPTIMA. OBLIGACIONES DE EL COMITENTE",
      "OCTAVA. REVISIONES Y SERVICIOS ADICIONALES",
      "NOVENA. PROPIEDAD INTELECTUAL",
      "DÉCIMA. CONFIDENCIALIDAD",
      "UNDÉCIMA. RESOLUCIÓN",
      "DUODÉCIMA. CONDICIONES PARTICULARES",
      "DECIMOTERCERA. DOMICILIO Y JURISDICCIÓN",
      "1. Entrega del expediente en PDF.",
      "2. La impresión se coordina por escrito.",
      "jueces y tribunales de Arequipa",
      "Firmado en Arequipa, a los 4 días del mes de diciembre de 2026, en dos ejemplares.",
      "desde el 4 de enero de 2027",
      "7 días hábiles",
      "3 rondas de revisión por etapa",
      "incluye IGV 18%",
      formatPen(result.subtotal),
      formatPen(result.taxAmount),
      formatPen(result.total),
      formatPen(paymentAmounts(result.total, quote.payment.installments)[0]),
      quote.schedule[0].label,
      "Entrega final",
    ]) {
      expect(text).toContain(line);
    }
    expect(text).not.toContain("Recibos por Honorarios");
    expect(text).not.toContain("VISTA PREVIA");
    expect(contractPdfFilename(quote)).toBe("CONTRATO_COT-2026-007_casa-los-alamos.pdf");
  });

  it("uses default terms for old quotes and renumbers after omitting blank conditions", () => {
    const quote = {
      ...sampleQuote("rxh"),
      contract: undefined,
      location: "",
      signerName: "Arq. Mónica Flores",
      signerDocument: "DNI: 56781234",
      conditions: ["  "],
    };
    const pdf = buildContractPdf(quote, calculateFeeQuote(quote.input), {
      studio,
      date,
      watermark: true,
    });
    const text = pdfText(pdf.output());

    expect(text).toContain("EL LOCADOR: Arq. Mónica Flores, con DNI 56781234");
    expect(text).toContain("Se emitirán Recibos por Honorarios.");
    expect(text).toContain(
      "EL COMITENTE efectuará la retención del Impuesto a la Renta de cuarta categoría",
    );
    expect(text).not.toContain("incluye IGV");
    expect(text).toContain("reciba el adelanto y la documentación");
    expect(text).toContain("5 días hábiles");
    expect(text).toContain("2 rondas de revisión por etapa");
    expect(text).not.toContain("CONDICIONES PARTICULARES");
    expect(text).toContain("DUODÉCIMA. DOMICILIO Y JURISDICCIÓN");
    expect(text).toContain("jueces y tribunales de Lima");
    expect(text.match(/VISTA PREVIA/g)).toHaveLength(pdf.getNumberOfPages());
  });

  it("paginates long tables and clauses with branded headers and footers on every page", () => {
    const quote = sampleQuote("igv");
    quote.schedule = Array.from({ length: 45 }, (_, index) => ({
      label: "Hito de coordinación " + (index + 1),
      fromWeek: 1,
      toWeek: 2,
    }));
    quote.conditions = [
      "Revisión de planos y coordinación con los especialistas. ".repeat(180) +
        "Fin de la condición.",
    ];
    const pdf = buildContractPdf(quote, calculateFeeQuote(quote.input), {
      studio,
      date,
      watermark: false,
    });
    const text = pdfText(pdf.output());
    const pages = pdf.getNumberOfPages();

    expect(pages).toBeGreaterThan(3);
    expect(text.match(/Estudio Norte · RUC/g)).toHaveLength(pages);
    for (let page = 1; page <= pages; page += 1) {
      expect(text).toContain("Página " + page + " de " + pages);
    }
    expect(text).toContain("Hito de coordinación 45");
    expect(text).toContain("Fin de la condición.");
    expect(text).toContain("DECIMOTERCERA. DOMICILIO Y JURISDICCIÓN");
  });
});
