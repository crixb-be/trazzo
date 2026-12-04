import type { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { StudioProfile } from "@/lib/offline/db";
import { DEFAULT_STUDIO_PROFILE } from "@/lib/offline/profile";
import { addFittedPdfImage } from "./images";
import type { SignatureParty } from "./signatures";

export interface LetterheadOptions {
  studio?: StudioProfile;
  professional?: { fullName: string; capNumber: string };
  watermark: boolean;
  date?: Date;
}

export type PdfWithTable = jsPDF & { lastAutoTable?: { finalY: number } };
export type Rgb = [number, number, number];

export const INK: Rgb = [26, 27, 31];
export const MUTED: Rgb = [107, 109, 117];
export const WHITE: Rgb = [255, 255, 255];
export function pdfSlug(value: string, fallback: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || fallback
  );
}

function parseHex(value: string, fallback: Rgb): Rgb {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return fallback;
  return [
    Number.parseInt(match[1].slice(0, 2), 16),
    Number.parseInt(match[1].slice(2, 4), 16),
    Number.parseInt(match[1].slice(4, 6), 16),
  ];
}

export function tint(color: Rgb, amount: number): Rgb {
  return color.map((channel) => Math.round(255 + (channel - 255) * amount)) as Rgb;
}

export function letterheadFrom(options: LetterheadOptions) {
  const studio = {
    ...DEFAULT_STUDIO_PROFILE,
    ...(options.studio ?? {}),
    ...(options.professional ?? {}),
  };
  const primary = parseHex(studio.brandPrimary, [19, 41, 75]);
  const secondary = parseHex(studio.brandSecondary, [197, 155, 39]);
  return { studio, primary, secondary, soft: tint(primary, 0.06) };
}

export function addLogoOrMonogram(
  pdf: jsPDF,
  studio: StudioProfile,
  x: number,
  y: number,
  maxWidth: number,
  maxHeight: number,
  primary: Rgb,
): void {
  if (studio.logoDataUrl) {
    try {
      addFittedPdfImage(pdf, studio.logoDataUrl, x, y, maxWidth, maxHeight);
      return;
    } catch {
      // Fall back to the monogram when a user-provided image is not embeddable.
    }
  }
  pdf.setFillColor(...primary);
  pdf.circle(x + maxWidth / 2, y + maxHeight / 2, Math.min(maxWidth, maxHeight) / 2, "F");
  pdf.setTextColor(...WHITE);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(Math.min(maxHeight * 0.8, 18));
  const initials =
    studio.studioName
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => word[0])
      .join("")
      .slice(0, 2) || "T";
  pdf.text(initials.toUpperCase(), x + maxWidth / 2, y + maxHeight * 0.64, { align: "center" });
}

export function sectionTitle(
  pdf: jsPDF,
  number: string,
  title: string,
  y: number,
  primary: Rgb,
  secondary: Rgb,
): number {
  pdf.setFillColor(...primary);
  pdf.rect(18, y - 7, 7, 7, "F");
  pdf.setTextColor(...WHITE);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  pdf.text(number, 21.5, y - 2.2, { align: "center" });
  pdf.setTextColor(...primary);
  pdf.setFontSize(10.5);
  pdf.text(title.toUpperCase(), 29, y - 1.5);
  pdf.setDrawColor(...secondary);
  pdf.setLineWidth(0.3);
  pdf.line(18, y + 3, 192, y + 3);
  return y + 10;
}

function drawFooter(
  pdf: jsPDF,
  studio: StudioProfile,
  page: number,
  total: number,
  secondary: Rgb,
  watermark: boolean,
  fallback: string,
): void {
  const height = pdf.internal.pageSize.getHeight();
  pdf.setDrawColor(...secondary);
  pdf.setLineWidth(0.25);
  pdf.line(18, height - 17, 192, height - 17);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...MUTED);
  const identity = [studio.studioName, studio.ruc ? "RUC " + studio.ruc : "", studio.address]
    .filter(Boolean)
    .join(" · ");
  pdf.text(identity || fallback, 18, height - 11);
  pdf.text("Página " + page + " de " + total, 192, height - 11, { align: "right" });
  if (watermark)
    pdf.text("Descarga sin marca de agua con los planes Estudiante o PRO.", 18, height - 6);
}

export function drawWatermark(pdf: jsPDF): void {
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  pdf.saveGraphicsState();
  pdf.setGState(
    new (pdf.GState as unknown as new (options: { opacity: number }) => never)({ opacity: 0.1 }),
  );
  pdf.setTextColor(130, 130, 130);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(25);
  pdf.text("VISTA PREVIA · TRAZZO GRATIS", width / 2, height / 2, { angle: 35, align: "center" });
  pdf.restoreGraphicsState();
}

export function addContentHeader(
  pdf: jsPDF,
  studio: StudioProfile,
  date: string,
  primary: Rgb,
  secondary: Rgb,
): void {
  addLogoOrMonogram(pdf, studio, 18, 8, 20, 11, primary);
  pdf.setTextColor(...primary);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text(studio.studioName || "TRAZZO", 192, 13, { align: "right" });
  pdf.setTextColor(...MUTED);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(date, 192, 18, { align: "right" });
  pdf.setDrawColor(...secondary);
  pdf.setLineWidth(0.3);
  pdf.line(18, 24, 192, 24);
}

export function letterheadTable(
  pdf: jsPDF,
  startY: number,
  head: string[][],
  body: string[][],
  foot: string[][],
  primary: Rgb,
  soft: Rgb,
  pageMargins?: { top: number; bottom: number },
): number {
  // Money and duration live in the last column; it is the one aligned right.
  const lastColumn = (head[0]?.length ?? 1) - 1;
  autoTable(pdf, {
    startY,
    margin: { left: 18, right: 18, ...pageMargins },
    head,
    body,
    foot,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      textColor: INK,
      lineColor: [220, 218, 211],
      lineWidth: 0.15,
      cellPadding: 3,
    },
    headStyles: { fillColor: primary, textColor: WHITE, fontStyle: "bold" },
    alternateRowStyles: { fillColor: soft },
    footStyles: { fillColor: WHITE, textColor: INK },
    columnStyles: { [lastColumn]: { halign: "right", cellWidth: 34 } },
    didParseCell: (data) => {
      if (data.section === "foot" && data.row.index === foot.length - 1) {
        data.cell.styles.fillColor = primary;
        data.cell.styles.textColor = WHITE;
        data.cell.styles.fontStyle = "bold";
      }
      if (data.column.index === lastColumn) data.cell.styles.halign = "right";
    },
  });
  return (pdf as PdfWithTable).lastAutoTable?.finalY ?? startY + 20;
}

/** Signature block geometry (mm). */
const SIGNATURE = {
  /** Blank space above the line reserved for the handwritten signature (~62 pt). */
  signingSpace: 22,
  columnWidth: 64,
  leftX: 22,
  rightX: 124,
  /** Total height needed: intro + signing space + role, name and two detail lines. */
  blockHeight: 62,
};

function drawSignatureParty(
  pdf: jsPDF,
  party: SignatureParty,
  x: number,
  lineY: number,
  primary: Rgb,
  secondary: Rgb,
): void {
  const center = x + SIGNATURE.columnWidth / 2;
  pdf.setDrawColor(...secondary);
  pdf.setLineWidth(0.4);
  pdf.line(x, lineY, x + SIGNATURE.columnWidth, lineY);

  let y = lineY + 6;
  pdf.setTextColor(...primary);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.text(party.role, center, y, { align: "center", charSpace: 0.4 });

  if (party.name) {
    y += 6;
    pdf.setTextColor(...INK);
    pdf.setFontSize(10.5);
    const nameLines = pdf.splitTextToSize(party.name, SIGNATURE.columnWidth) as string[];
    pdf.text(nameLines, center, y, { align: "center" });
    y += (nameLines.length - 1) * 4.6;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...MUTED);
  for (const detail of party.details) {
    y += 5;
    pdf.text(detail, center, y, { align: "center" });
  }
}

export function addSignatures(
  pdf: jsPDF,
  parties: [SignatureParty, SignatureParty],
  primary: Rgb,
  secondary: Rgb,
  y: number,
  startNewPage: () => void,
  closing?: string,
): void {
  const footerTop = pdf.internal.pageSize.getHeight() - 17;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const closingLines = closing ? (pdf.splitTextToSize(closing, 174) as string[]) : undefined;
  const closingHeight = closingLines ? (closingLines.length - 1) * 4 : 0;
  let blockHeight = SIGNATURE.blockHeight;
  if (closingLines) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    for (const party of parties) {
      const nameLines = pdf.splitTextToSize(party.name, SIGNATURE.columnWidth) as string[];
      const partyHeight = 42 + (nameLines.length - 1) * 4.6 + party.details.length * 5;
      blockHeight = Math.max(blockHeight, partyHeight);
    }
  }
  if (y + blockHeight + closingHeight > footerTop - 4) {
    startNewPage();
    y = 40;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...MUTED);
  pdf.text(
    closingLines ?? "En señal de conformidad, ambas partes suscriben la presente propuesta.",
    18,
    y,
  );

  const lineY = y + closingHeight + 6 + SIGNATURE.signingSpace;
  const [contractor, designer] = parties;
  drawSignatureParty(pdf, contractor, SIGNATURE.leftX, lineY, primary, secondary);
  drawSignatureParty(pdf, designer, SIGNATURE.rightX, lineY, primary, secondary);
}

export function finishLetterhead(
  pdf: jsPDF,
  studio: StudioProfile,
  secondary: Rgb,
  watermark: boolean,
  firstPage: number,
  fallback = "Propuesta generada con TRAZZO",
): void {
  const totalPages = pdf.getNumberOfPages();
  for (let page = firstPage; page <= totalPages; page += 1) {
    pdf.setPage(page);
    drawFooter(pdf, studio, page, totalPages, secondary, watermark, fallback);
  }
  if (watermark) {
    for (let page = firstPage; page <= totalPages; page += 1) {
      pdf.setPage(page);
      drawWatermark(pdf);
    }
  }
}
