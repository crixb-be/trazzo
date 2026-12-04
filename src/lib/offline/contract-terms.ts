import type { ContractTerms, FeeQuote, StudioProfile } from "./db";

export function defaultContractTerms(
  quote: Pick<FeeQuote, "location" | "signerDocument">,
  studio?: Pick<StudioProfile, "address">,
  clientAddress?: string,
): ContractTerms {
  const dni = quote.signerDocument?.trim().match(/^(?:DNI\s*:?\s*)?(\d{8})$/i);
  return {
    clientAddress: clientAddress?.trim() ?? "",
    professionalAddress: studio?.address.trim() ?? "",
    professionalDocument: dni?.[1] ?? "",
    startDate: "",
    revisionsIncluded: 2,
    approvalDays: 5,
    city: quote.location.trim() || "Lima",
  };
}
