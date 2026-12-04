import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  FEE_TYPOLOGIES,
  formatPen,
  lineDetailForProposal,
  formatWeekRange,
  groupDeliverables,
  paymentAmounts,
  type FeeQuoteResult,
} from "@/lib/calculators/fees";
import type { FeeQuote, StudioProfile } from "@/lib/offline/db";
import {
  addContentHeader,
  addLogoOrMonogram,
  addSignatures,
  drawWatermark,
  finishLetterhead,
  INK,
  letterheadFrom,
  letterheadTable,
  MUTED,
  pdfSlug,
  sectionTitle,
  tint,
  type LetterheadOptions,
  type PdfWithTable,
  type Rgb,
} from "./letterhead";
import { signatureParties } from "./signatures";

export type ProposalOptions = LetterheadOptions;

const months = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function dateLabel(date: Date): string {
  return date.getDate() + " de " + months[date.getMonth()] + " de " + date.getFullYear();
}

function typologyLabel(value: string): string {
  return FEE_TYPOLOGIES.find((item) => item.value === value)?.label ?? value;
}

function addCover(
  pdf: jsPDF,
  quote: FeeQuote,
  studio: StudioProfile,
  date: string,
  primary: Rgb,
  secondary: Rgb,
): void {
  pdf.setFillColor(...primary);
  pdf.rect(0, 0, 14, 297, "F");
  pdf.setFillColor(...secondary);
  pdf.rect(14, 0, 2.5, 297, "F");
  pdf.setFillColor(...primary);
  pdf.triangle(140, 0, 210, 0, 210, 70, "F");
  pdf.setFillColor(...secondary);
  pdf.lines(
    [
      [0, 0],
      [70, 70],
    ],
    137,
    2,
    [1, 1],
    "F",
    true,
  );
  pdf.triangle(186, 297, 210, 297, 210, 273, "F");
  addLogoOrMonogram(pdf, studio, 30, 28, 55, 30, primary);
  pdf.setTextColor(...primary);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text((studio.studioName || "TRAZZO").toUpperCase(), 30, 65);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  // Under the studio name: its address when known; TRAZZO keeps its tagline.
  pdf.text(
    studio.studioName ? studio.address || "Arquitectura y proyectos" : "Del estudio a la obra",
    30,
    71,
  );
  const title =
    quote.documentType === "cotizacion"
      ? "COTIZACIÓN DE DISEÑO Y PROYECTO"
      : "PROPUESTA DE SERVICIOS PROFESIONALES";
  pdf.setTextColor(...primary);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(24);
  pdf.text(pdf.splitTextToSize(title, 145), 30, 108);
  pdf.setDrawColor(...secondary);
  pdf.setLineWidth(1);
  pdf.line(30, 143, 70, 143);
  pdf.setTextColor(...INK);
  pdf.setFontSize(17);
  pdf.text(quote.projectName || "Proyecto sin nombre", 30, 157);
  pdf.setTextColor(...MUTED);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(quote.location || "Ubicación por confirmar", 30, 166);
  pdf.setFontSize(9);
  pdf.text(quote.code + " · " + date, 30, 176);
  pdf.setFillColor(...tint(secondary, 0.06));
  pdf.rect(30, 198, 150, 39, "F");
  pdf.setFillColor(...secondary);
  pdf.rect(30, 198, 2, 39, "F");
  pdf.setTextColor(...secondary);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text("EL CONTRATANTE", 38, 208);
  pdf.setTextColor(...INK);
  pdf.setFontSize(14);
  pdf.text(quote.clientName || "Cliente por confirmar", 38, 218);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text("Proyecto: " + (quote.projectName || "—"), 38, 226);
  pdf.text("Ubicación: " + (quote.location || "—"), 38, 233);
  pdf.setTextColor(...MUTED);
  pdf.setFontSize(8);
  const author = [
    studio.fullName ? "Arq. " + studio.fullName : "",
    studio.capNumber ? "CAP N° " + studio.capNumber : "",
  ]
    .filter(Boolean)
    .join(" · ");
  pdf.text("Elaborado por: " + (author || "TRAZZO"), 30, 270);
  pdf.text(
    [studio.studioName, studio.ruc ? "RUC " + studio.ruc : "", studio.address]
      .filter(Boolean)
      .join(" · ") || "TRAZZO · Del estudio a la obra",
    30,
    278,
  );
}

export function buildProposalPdf(
  quote: FeeQuote,
  result: FeeQuoteResult,
  options: ProposalOptions,
): jsPDF {
  const { studio, primary, secondary, soft } = letterheadFrom(options);
  const date = dateLabel(options.date ?? new Date());
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  addCover(pdf, quote, studio, date, primary, secondary);
  if (options.watermark) drawWatermark(pdf);
  pdf.addPage();
  let y = 32;
  addContentHeader(pdf, studio, date, primary, secondary);
  y = sectionTitle(pdf, "01", "Resumen del proyecto", y, primary, secondary);
  autoTable(pdf, {
    startY: y,
    margin: { left: 18, right: 18 },
    body: [
      [
        "Tipología",
        typologyLabel(quote.input.typology),
        "Área techada",
        quote.input.areaM2.toFixed(2) + " m²",
      ],
      ["Pisos", String(quote.input.floors), "Ubicación", quote.location || "—"],
      ["Plazo total", quote.input.weeks + " semanas", "Documento", quote.code],
    ],
    theme: "plain",
    styles: { font: "helvetica", fontSize: 9, textColor: INK, cellPadding: 2 },
    columnStyles: {
      0: { fontStyle: "bold", textColor: MUTED, cellWidth: 30 },
      2: { fontStyle: "bold", textColor: MUTED, cellWidth: 30 },
    },
  });
  y = (pdf as PdfWithTable).lastAutoTable?.finalY ?? y + 24;
  y += 10;
  y = sectionTitle(pdf, "02", "Propuesta económica", y, primary, secondary);
  const foot: string[][] = [["", "Subtotal", formatPen(result.subtotal)]];
  if (result.taxLabel === "IGV 18%") foot.push(["", "IGV 18%", formatPen(result.taxAmount)]);
  else {
    foot.push(["", "Recibo por Honorarios", "—"]);
    if (result.retention > 0)
      foot.push(["", "Retención 8% (si aplica)", "- " + formatPen(result.retention)]);
  }
  foot.push(["", "TOTAL", formatPen(result.total)]);
  y =
    letterheadTable(
      pdf,
      y,
      [["Ítem", "Detalle", "Subtotal"]],
      result.lines.map((line) => [line.label, lineDetailForProposal(line), formatPen(line.amount)]),
      foot,
      primary,
      soft,
    ) + 10;
  const amounts = paymentAmounts(result.total, quote.payment.installments);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(...primary);
  const cards = quote.payment.installments.slice(0, 3);
  const cardWidth = 174 / Math.max(cards.length, 1);
  cards.forEach((installment, index) => {
    const x = 18 + index * cardWidth;
    pdf.setFillColor(...soft);
    pdf.roundedRect(x, y, cardWidth - 5, 22, 2, 2, "F");
    pdf.text(index === 0 ? "ADELANTO (40%)" : "SALDO · " + installment.pct + "%", x + 4, y + 7);
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(formatPen(amounts[index] ?? 0), x + 4, y + 16);
    pdf.setTextColor(...primary);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
  });
  y += 32;
  y = sectionTitle(pdf, "03", "Alcance y entregables", y, primary, secondary);
  for (const group of groupDeliverables(quote.input, quote.deliverables)) {
    if (y > 260) {
      pdf.addPage();
      addContentHeader(pdf, studio, date, primary, secondary);
      y = 32;
    }
    pdf.setTextColor(...primary);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text(group.group, 22, y);
    y += 5;
    pdf.setTextColor(...INK);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    for (const item of group.items) {
      // Square bullet drawn as a shape: "▪" is not in the standard PDF fonts.
      const lines = pdf.splitTextToSize(item, 160) as string[];
      pdf.setFillColor(...secondary);
      pdf.rect(25, y - 2.1, 1.6, 1.6, "F");
      pdf.text(lines, 29, y);
      y += lines.length * 4 + 2;
    }
    y += 2;
  }
  y += 4;
  if (y > 245) {
    pdf.addPage();
    addContentHeader(pdf, studio, date, primary, secondary);
    y = 32;
  }
  y = sectionTitle(pdf, "04", "Cronograma", y, primary, secondary);
  y =
    letterheadTable(
      pdf,
      y,
      [["Hito", "Semanas", "Duración"]],
      quote.schedule.map((item) => [
        item.label,
        formatWeekRange(item),
        item.toWeek -
          item.fromWeek +
          1 +
          (item.toWeek - item.fromWeek === 0 ? " semana" : " semanas"),
      ]),
      [],
      primary,
      soft,
    ) + 10;
  if (y > 245) {
    pdf.addPage();
    addContentHeader(pdf, studio, date, primary, secondary);
    y = 32;
  }
  y = sectionTitle(pdf, "05", "Forma de pago", y, primary, secondary);
  y =
    letterheadTable(
      pdf,
      y,
      [["Armada", "Concepto", "%", "Monto"]],
      quote.payment.installments.map((item, index) => [
        item.label,
        index === 0 ? "Adelanto" : "Saldo",
        item.pct + "%",
        formatPen(amounts[index] ?? 0),
      ]),
      [],
      primary,
      soft,
    ) + 10;
  if (y > 245) {
    pdf.addPage();
    addContentHeader(pdf, studio, date, primary, secondary);
    y = 32;
  }
  y = sectionTitle(pdf, "06", "Condiciones y cláusulas", y, primary, secondary);
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  for (const [index, condition] of quote.conditions.entries()) {
    const lines = pdf.splitTextToSize(index + 1 + ". " + condition, 170) as string[];
    pdf.text(lines, 21, y);
    y += lines.length * 4.5 + 3;
  }
  addSignatures(pdf, signatureParties(quote, studio), primary, secondary, y + 10, () => {
    pdf.addPage();
    addContentHeader(pdf, studio, date, primary, secondary);
  });
  finishLetterhead(pdf, studio, secondary, options.watermark, 2);
  return pdf;
}

export function exportProposalPdf(
  quote: FeeQuote,
  result: FeeQuoteResult,
  options: ProposalOptions,
): void {
  buildProposalPdf(quote, result, options).save(
    quote.code + "_" + pdfSlug(quote.projectName, "propuesta") + ".pdf",
  );
}
