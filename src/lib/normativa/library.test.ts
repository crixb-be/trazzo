import { describe, expect, it } from "vitest";
import { isVerifiedSource } from "@/data/rne/verification";
import { RNE_CARDS } from "@/data/seed-rne";
import { getLibraryNorm, RNE_LIBRARY } from "./library";

describe("Biblioteca normativa", () => {
  it("cubre todas las fichas de la semilla sin duplicar códigos", () => {
    const codes = new Set(RNE_LIBRARY.map(({ code }) => code));
    expect(codes.size).toBe(RNE_LIBRARY.length);
    for (const { norm_code } of RNE_CARDS) {
      expect(codes.has(norm_code), norm_code).toBe(true);
    }
    expect(getLibraryNorm("A.100")?.cardCount).toBe(1);
  });

  it("incluye las normas de consulta en sus grupos", () => {
    expect(RNE_LIBRARY.slice(0, 3).map(({ code, group }) => [code, group])).toEqual([
      ["G.010", "Generales"],
      ["G.020", "Generales"],
      ["G.040", "Generales"],
    ]);
    for (const code of ["A.030", "A.050", "A.060", "A.110"]) {
      expect(getLibraryNorm(code)).toMatchObject({ group: "Arquitectura", cardCount: 1 });
    }
    expect(getLibraryNorm("E.030")).toMatchObject({ group: "Estructuras", cardCount: 1 });
  });

  it("cuenta las fichas y toma las resoluciones de su evidencia", () => {
    for (const norm of RNE_LIBRARY) {
      const cards = RNE_CARDS.filter(({ norm_code }) => norm_code === norm.code);
      const verified = cards.filter(isVerifiedSource).length;
      const resolutions = cards.flatMap(({ source_resolution }) =>
        source_resolution ? [source_resolution] : [],
      );
      expect(norm.cardCount).toBe(cards.length);
      expect(norm.verifiedCount).toBe(verified);
      expect(norm.pendingCount).toBe(cards.length - verified);
      if (resolutions.length) expect(resolutions).toContain(norm.latestResolution);
      else expect(norm.latestResolution).toBeNull();
    }
    expect(getLibraryNorm("A.020")?.latestResolution).toBe("RM 188-2021-VIVIENDA");
    expect(getLibraryNorm("IS.010")?.latestResolution).toContain("0107-2025-VIVIENDA");
  });

  it("solo enlaza fuentes HTTPS y distingue las normas complementarias", () => {
    for (const norm of RNE_LIBRARY) {
      const hosts = norm.officialLinks.map(({ href }) => {
        const url = new URL(href);
        expect(url.protocol).toBe("https:");
        return url.hostname;
      });
      expect(hosts).toContain("busquedas.elperuano.pe");
      expect(hosts.filter((host) => host === "www.gob.pe")).toHaveLength(norm.isRne ? 2 : 0);
      expect(hosts.includes("cdn.www.gob.pe")).toBe(norm.code === "A.020");
    }
    expect(getLibraryNorm("NTS 113")).toMatchObject({ issuer: "MINSA", isRne: false });
    expect(getLibraryNorm("MINEDU 208")).toMatchObject({ issuer: "MINEDU", isRne: false });
  });
});
