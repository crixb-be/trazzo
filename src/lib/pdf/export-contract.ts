import { jsPDF } from "jspdf";
import {
  FEE_TYPOLOGIES,
  formatPen,
  formatWeekRange,
  groupDeliverables,
  paymentAmounts,
  type FeeQuoteResult,
} from "@/lib/calculators/fees";
import { defaultContractTerms } from "@/lib/offline/contract-terms";
import type { FeeQuote } from "@/lib/offline/db";
import {
  addContentHeader,
  addSignatures,
  finishLetterhead,
  INK,
  letterheadFrom,
  letterheadTable,
  pdfSlug,
  sectionTitle,
  type LetterheadOptions,
} from "./letterhead";
import { signatureParties } from "./signatures";

export type ContractOptions = LetterheadOptions;

const CLAUSE_ORDINALS = [
  "PRIMERA",
  "SEGUNDA",
  "TERCERA",
  "CUARTA",
  "QUINTA",
  "SEXTA",
  "SÉPTIMA",
  "OCTAVA",
  "NOVENA",
  "DÉCIMA",
  "UNDÉCIMA",
  "DUODÉCIMA",
  "DECIMOTERCERA",
];

const limaDate = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Lima",
});

const LEFT = 18;
const RIGHT = 192;
const CONTENT_TOP = 36;
const LINE_HEIGHT = 4.6;

export function buildContractPdf(
  quote: FeeQuote,
  result: FeeQuoteResult,
  options: ContractOptions,
): jsPDF {
  const { studio, primary, secondary, soft } = letterheadFrom(options);
  const defaults = defaultContractTerms(quote, studio);
  const terms = { ...defaults, ...quote.contract };
  const date = options.date ?? new Date();
  const dateParts = limaDate.formatToParts(date);
  const day = dateParts.find((part) => part.type === "day")?.value;
  const month = dateParts.find((part) => part.type === "month")?.value;
  const year = dateParts.find((part) => part.type === "year")?.value;
  const city = terms.city.trim() || defaults.city;
  const start = Date.parse(terms.startDate + "T12:00:00Z");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  const contentBottom = pdf.internal.pageSize.getHeight() - 24;
  let y = CONTENT_TOP;
  let clauseIndex = 0;

  function newPage() {
    pdf.addPage();
    y = CONTENT_TOP;
  }

  function ensureSpace(height: number) {
    if (y + height > contentBottom) newPage();
  }

  function paragraph(text: string, { x = LEFT, bold = false, size = 10, gap = 3 } = {}) {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...INK);
    const lines = pdf.splitTextToSize(text, RIGHT - x) as string[];
    const spacing = Math.max(LINE_HEIGHT, (size * 1.15) / pdf.internal.scaleFactor);
    for (const line of lines) {
      ensureSpace(0);
      pdf.text(line, x, y);
      y += spacing;
    }
    y += gap;
  }

  function clause(title: string, text?: string) {
    ensureSpace(23);
    if (y > CONTENT_TOP) y += 3;
    const ordinal = CLAUSE_ORDINALS[clauseIndex];
    clauseIndex += 1;
    y = sectionTitle(
      pdf,
      String(clauseIndex).padStart(2, "0"),
      ordinal + ". " + title,
      y,
      primary,
      secondary,
    );
    if (text) paragraph(text);
  }

  function table(head: string[], rows: string[][]) {
    ensureSpace(20);
    y =
      letterheadTable(pdf, y, [head], rows, [], primary, soft, { top: CONTENT_TOP, bottom: 24 }) +
      10;
  }

  const [client, professional] = signatureParties(quote, studio);
  client.role = "EL COMITENTE";
  professional.role = "EL LOCADOR";
  professional.details = [
    terms.professionalDocument.trim() && "DNI: " + terms.professionalDocument.trim(),
    studio.capNumber.trim() && "N° CAP: " + studio.capNumber.trim(),
    studio.ruc.trim() && "RUC del estudio: " + studio.ruc.trim(),
  ].filter(Boolean);

  y += 7;
  paragraph("CONTRATO DE LOCACIÓN DE SERVICIOS\nPROFESIONALES DE ARQUITECTURA", {
    bold: true,
    size: 16,
    gap: 4,
  });
  paragraph(quote.code, { bold: true, size: 9, gap: 5 });
  paragraph(
    "Conforme a los artículos 1764 y siguientes del Código Civil peruano, las partes celebran el presente contrato de locación de servicios profesionales.",
  );
  paragraph(
    `EL COMITENTE: ${client.name || "nombre por consignar"}, con DNI/RUC ${quote.clientDocument?.trim() || "por consignar"}, con domicilio en ${terms.clientAddress.trim() || "dirección por consignar"}.`,
  );
  const studioRuc = studio.ruc.trim() ? `, RUC del estudio ${studio.ruc.trim()}` : "";
  paragraph(
    `EL LOCADOR: ${professional.name || "nombre por consignar"}, con DNI ${terms.professionalDocument.trim() || "por consignar"} y N° CAP ${studio.capNumber.trim() || "por consignar"}${studioRuc}, con domicilio en ${terms.professionalAddress.trim() || "dirección por consignar"}.`,
  );

  const typology =
    FEE_TYPOLOGIES.find((item) => item.value === quote.input.typology)?.label ??
    quote.input.typology;
  clause(
    "Objeto",
    `EL COMITENTE encarga a EL LOCADOR los servicios de arquitectura para el proyecto «${quote.projectName}», de tipología ${typology}, ubicado en ${quote.location.trim() || "el predio cuya ubicación está por consignar"}, con ${quote.input.areaM2.toFixed(2)} m² de área techada y ${quote.input.floors} ${quote.input.floors === 1 ? "piso" : "pisos"}.`,
  );

  const deliverables = groupDeliverables(quote.input, quote.deliverables);
  clause(
    "Alcance y entregables",
    deliverables.length
      ? "EL LOCADOR prestará los servicios y entregará los productos detallados a continuación."
      : "Los servicios corresponden al encargo descrito en la primera cláusula.",
  );
  for (const group of deliverables) {
    ensureSpace(12);
    paragraph(group.group, { bold: true, x: 22, gap: 1 });
    for (const item of group.items) paragraph("• " + item, { x: 26, gap: 1 });
    y += 2;
  }

  const commencement = Number.isFinite(start)
    ? "desde el " + limaDate.format(start)
    : "desde que EL LOCADOR reciba el adelanto y la documentación a cargo de EL COMITENTE";
  const weeks = quote.input.weeks === 1 ? "1 semana" : quote.input.weeks + " semanas";
  const approvalPeriod =
    terms.approvalDays === 1 ? "1 día hábil" : terms.approvalDays + " días hábiles";
  clause(
    "Plazo",
    `El plazo total es de ${weeks} ${commencement}. EL COMITENTE dispone de ${approvalPeriod} desde la recepción de cada entrega para aprobarla o enviar sus observaciones. Las demoras atribuibles a EL COMITENTE amplían el plazo por el tiempo de retraso que ocasionen.`,
  );
  if (quote.schedule.length) {
    table(
      ["Hito", "Semanas", "Duración"],
      quote.schedule.map((item) => {
        const duration = item.toWeek - item.fromWeek + 1;
        return [
          item.label,
          formatWeekRange(item),
          duration + (duration === 1 ? " semana" : " semanas"),
        ];
      }),
    );
  }

  const tax =
    quote.input.tax === "igv"
      ? `El monto incluye IGV 18% por ${formatPen(result.taxAmount)}.`
      : "Se emitirán Recibos por Honorarios. De corresponder, EL COMITENTE efectuará la retención del Impuesto a la Renta de cuarta categoría.";
  clause(
    "Honorarios",
    `Los honorarios ascienden a ${formatPen(result.total)}. El subtotal es de ${formatPen(result.subtotal)}. ${tax}`,
  );

  clause("Forma de pago", "EL COMITENTE pagará los honorarios en las siguientes armadas.");
  const amounts = paymentAmounts(result.total, quote.payment.installments);
  table(
    ["Armada", "%", "Monto"],
    quote.payment.installments.map((item, index) => [
      item.label,
      item.pct + "%",
      formatPen(amounts[index]),
    ]),
  );

  clause(
    "Obligaciones de EL LOCADOR",
    "Prestar los servicios con autonomía y diligencia profesional, aplicar la normativa técnica correspondiente, efectuar las entregas según el alcance acordado e informar oportunamente sobre hechos que afecten el desarrollo del proyecto.",
  );
  clause(
    "Obligaciones de EL COMITENTE",
    `Proporcionar la partida registral, el certificado de parámetros urbanísticos y edificatorios y el levantamiento o los planos existentes, según corresponda al predio. También deberá pagar puntualmente y aprobar u observar por escrito cada entrega dentro de ${approvalPeriod} de recibida.`,
  );
  const revisions = terms.revisionsIncluded === 1 ? "1 ronda" : terms.revisionsIncluded + " rondas";
  clause(
    "Revisiones y servicios adicionales",
    `Los honorarios cubren ${revisions} de revisión por etapa dentro del alcance contratado. Los cambios solicitados después de aprobar una etapa y los servicios fuera del alcance se cotizarán por separado y requerirán la aprobación de EL COMITENTE antes de su ejecución.`,
  );
  clause(
    "Propiedad intelectual",
    "De conformidad con el D. Leg. N.° 822, el arquitecto conserva sus derechos morales sobre el proyecto. EL COMITENTE recibe una licencia para construir la obra una sola vez en el predio señalado en la primera cláusula. Cualquier reutilización requiere autorización escrita del titular de los derechos.",
  );
  clause(
    "Confidencialidad",
    "Ambas partes mantendrán en reserva la información técnica, comercial y personal a la que accedan con motivo del contrato. Podrán compartirla con quienes intervengan en el proyecto en la medida necesaria para ejecutarlo o cuando exista una obligación legal.",
  );
  clause(
    "Resolución",
    "Si EL COMITENTE deja de pagar una armada pactada o EL LOCADOR omite la entrega de un hito a su vencimiento, la parte afectada notificará el incumplimiento por escrito, mediante carta notarial, y concederá 15 días calendario para subsanarlo. Vencido ese plazo sin subsanación, podrá comunicar por escrito que se acoge a esta cláusula resolutoria expresa, conforme al artículo 1430 del Código Civil. Se pagarán los servicios efectivamente prestados según el avance acreditado, descontando los importes ya abonados.",
  );
  const conditions = quote.conditions.map((condition) => condition.trim()).filter(Boolean);
  if (conditions.length) {
    clause("Condiciones particulares");
    conditions.forEach((condition, index) => paragraph(index + 1 + ". " + condition, { x: 22 }));
  }
  clause(
    "Domicilio y jurisdicción",
    `Las partes señalan como domicilios los indicados al inicio del contrato y se someten a los jueces y tribunales de ${city}. Todo cambio de domicilio deberá comunicarse por escrito a la otra parte.`,
  );

  addSignatures(
    pdf,
    [client, professional],
    primary,
    secondary,
    y + 4,
    newPage,
    `Firmado en ${city}, a los ${day} días del mes de ${month} de ${year}, en dos ejemplares.`,
  );
  for (let page = 1; page <= pdf.getNumberOfPages(); page += 1) {
    pdf.setPage(page);
    addContentHeader(pdf, studio, limaDate.format(date), primary, secondary);
  }
  finishLetterhead(pdf, studio, secondary, options.watermark, 1, "Contrato generado con TRAZZO");
  return pdf;
}

export function contractPdfFilename(quote: Pick<FeeQuote, "code" | "projectName">): string {
  return "CONTRATO_" + quote.code + "_" + pdfSlug(quote.projectName, "contrato") + ".pdf";
}

export function exportContractPdf(
  quote: FeeQuote,
  result: FeeQuoteResult,
  options: ContractOptions,
): void {
  buildContractPdf(quote, result, options).save(contractPdfFilename(quote));
}
