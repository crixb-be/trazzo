import type { jsPDF } from "jspdf";

export async function sharePdf(
  pdf: jsPDF,
  filename: string,
  title: string,
): Promise<"shared" | "cancelled" | "downloaded"> {
  const file = new File([pdf.output("blob")], filename, { type: "application/pdf" });
  const files = [file];
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  pdf.save(filename);
  return "downloaded";
}
