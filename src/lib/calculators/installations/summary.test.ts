import { expect, it } from "vitest";
import { dailyDemand, hunterFlow, pumpFlow, storageDesign } from "./sanitary";
import { feederDesign, maxDemand } from "./electrical";
import { electricalSummary, INSTALLATIONS_REFERENCE_NOTE, sanitarySummary } from "./summary";

it("resume dotación, almacenamiento, Hunter y bombeo en formato WhatsApp", () => {
  const demand = dailyDemand({ kind: "unifamiliar", lotArea: 180 });
  const storage = storageDesign(demand.values.dailyLiters, { fireReserveLiters: 200 });
  const hunter = hunterFlow({
    use: "privado",
    counts: { "inodoro-tanque": 1, lavatorio: 1, ducha: 1 },
  });
  const pump = pumpFlow(hunter.values.flowLps, storage.values.tankLiters);
  const text = sanitarySummary({ demand, storage, hunter, pump });
  expect(text).toContain("*TRAZZO · Instalaciones sanitarias (IS.010)*\n• ");
  expect(text).toContain(`${(1500).toLocaleString("es-PE")} L/d`);
  expect(text).toContain(`${(1325).toLocaleString("es-PE")} L`);
  expect(text).toContain("6 UH");
  expect(text).toContain(`${(0.25).toLocaleString("es-PE")} L/s`);
  expect(text).toContain("200 L en cisterna");
  expect(text.endsWith(INSTALLATIONS_REFERENCE_NOTE)).toBe(true);
});

it("resume el cuadro de cargas, máxima demanda y protección", () => {
  const demand = maxDemand({
    area: 120,
    loads: [
      { id: "1", kind: "cocina", label: "Cocina eléctrica", watts: 8000, quantity: 1 },
      { id: "2", kind: "terma", label: "Terma", watts: 2000, quantity: 1 },
    ],
  });
  const text = electricalSummary({
    demand,
    feeder: feederDesign({ maxDemandW: demand.values.maxDemandW }),
    system: "1f-220",
  });
  expect(text).toContain("*TRAZZO · Instalaciones eléctricas (EM.010)*");
  expect(text).toContain("*Cuadro de cargas*");
  expect(text).toContain(`${(10000).toLocaleString("es-PE")} W`);
  expect(text).toContain("25 mm² NH-80");
  expect(text).toContain("ITM 2×80 A");
  expect(text).toContain("Caída de tensión");
  expect(text.endsWith(INSTALLATIONS_REFERENCE_NOTE)).toBe(true);
});
