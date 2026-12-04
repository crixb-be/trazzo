import { describe, expect, it } from "vitest";
import { defaultContractTerms } from "./contract-terms";

describe("default contract terms", () => {
  it("uses the project location with an empty start date and the agreed defaults", () => {
    expect(defaultContractTerms({ location: "  Arequipa  " })).toEqual({
      clientAddress: "",
      professionalAddress: "",
      professionalDocument: "",
      startDate: "",
      revisionsIncluded: 2,
      approvalDays: 5,
      city: "Arequipa",
    });
    expect(defaultContractTerms({ location: " " }).city).toBe("Lima");
  });

  it("prefills the studio address and only uses a signer document that is a DNI", () => {
    expect(
      defaultContractTerms(
        { location: "", signerDocument: "DNI: 01234567" },
        { address: " Av. Lima 123 " },
        " Av. Arequipa 321 ",
      ),
    ).toMatchObject({
      clientAddress: "Av. Arequipa 321",
      professionalAddress: "Av. Lima 123",
      professionalDocument: "01234567",
    });
    expect(
      defaultContractTerms({ location: "", signerDocument: "CAP N° 12345" }).professionalDocument,
    ).toBe("");
    expect(
      defaultContractTerms({ location: "", signerDocument: "RUC 20123456789" })
        .professionalDocument,
    ).toBe("");
  });
});
