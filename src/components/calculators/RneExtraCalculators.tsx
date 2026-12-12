"use client";
import { useState } from "react";
import { Card, NumberField } from "@/components/ui";
import { OCCUPANCY_USES, computeOccupancy } from "@/lib/calculators/occupancy";
import { computeFixtures, type FixtureUse } from "@/lib/calculators/fixtures";
import { computeDaylight } from "@/lib/calculators/daylight";
import { DiagramFor } from "@/components/svg-diagrams";
import { accessibleParking } from "@/lib/calculators/accessible-parking";
import { CalculatorResult } from "./CalculatorResult";
import type { RneTool } from "@/lib/calculators/types";
export function RneExtraCalculators({ tool }: { tool: RneTool }) {
  const [use, setUse] = useState<keyof typeof OCCUPANCY_USES>("oficina");
  const [area, setArea] = useState(95);
  const [factor, setFactor] = useState(9.5);
  const [fixtureUse, setFixtureUse] = useState<FixtureUse>("oficina");
  const [men, setMen] = useState(10);
  const [women, setWomen] = useState(10);
  const [light, setLight] = useState(10);
  const [vent, setVent] = useState(5);
  const [glass, setGlass] = useState(2);
  const [opening, setOpening] = useState(1);
  const [parking, setParking] = useState(20);
  let main = "",
    details = "",
    error = "";
  try {
    if (tool === "aforo") {
      main = computeOccupancy(area, factor) + " personas";
      details = `${area} m² / ${factor} m² por persona · ${OCCUPANCY_USES[use].ref}`;
    }
    if (tool === "sanitarios") {
      const m = computeFixtures(men, fixtureUse),
        w = computeFixtures(women, fixtureUse);
      main = `${m.toilets + w.toilets} inodoros estimados`;
      details = `Hombres: ${m.toilets} I, ${m.lavatories} L, ${m.urinals} U · Mujeres: ${w.toilets} I, ${w.lavatories} L. Poblaciones calculadas por separado.`;
    }
    if (tool === "luz") {
      const r = computeDaylight(area, light, vent, glass, opening);
      main = `${r.requiredGlazing.toFixed(2)} m² de iluminación`;
      details = `Apertura efectiva requerida ${r.requiredOpening.toFixed(2)} m² · vidrio: ${r.lightPass ? "alcanza" : "insuficiente"} · ventilación: ${r.ventPass ? "alcanza" : "insuficiente"}`;
    }
  } catch (e) {
    error = (e as Error).message;
  }
  if (tool === "parking") {
    const reserve =
      Number.isSafeInteger(parking) && parking >= 0 ? accessibleParking(parking) : null;
    return (
      <div className="calculator-layout">
        <Card className="calculator-inputs">
          <div className="eyebrow">Entrada / A.120</div>
          <h2>Estacionamientos accesibles</h2>
          <NumberField
            label="Total de estacionamientos"
            value={parking}
            min={0}
            step={1}
            onValueChange={(value) => setParking(value ?? NaN)}
          />
        </Card>
        <div className="calculator-visual">
          <DiagramFor type="parking-stall" params={{ width: 3.7, length: 5, transfer: 1.2 }} />
          {reserve !== null ? (
            <CalculatorResult
              eyebrow="Resultado / A.120-2023"
              main={reserve === 1 ? "1 plaza accesible" : reserve + " plazas accesibles"}
              details="Art. 20: hasta 500, reserva el 4 % redondeado hacia arriba. Desde 501, suma a las 20 plazas base una por cada 100 adicionales o fracción."
              checks={[]}
              warnings={["Art. 23: plaza individual de 3.70 × 5.00 m y altura libre de 2.10 m."]}
              copyText={
                "A.120-2023 · Reserva para " +
                parking +
                " estacionamientos: " +
                reserve +
                " plaza(s) accesible(s)."
              }
            />
          ) : (
            <p role="alert" className="warning">
              Ingresa un número entero de estacionamientos, desde cero.
            </p>
          )}
        </div>
      </div>
    );
  }
  const titles = {
    aforo: "Aforo por uso",
    sanitarios: "Aparatos sanitarios por uso",
    luz: "Iluminación y ventilación natural",
  };
  return (
    <section>
      <h2>{titles[tool]}</h2>
      <p className="warning">
        Por verificar · referencias de anteproyecto, pendientes de contraste con el RNE vigente. No
        certifican cumplimiento. Confirma norma específica, artículo, modificaciones y población
        aplicable antes de usar en expediente.
      </p>
      {tool === "aforo" && (
        <>
          <label>
            Uso
            <select
              className="input"
              value={use}
              onChange={(e) => {
                const u = e.target.value as typeof use;
                setUse(u);
                setFactor(OCCUPANCY_USES[u].factor);
              }}
            >
              {Object.entries(OCCUPANCY_USES).map(([u, v]) => (
                <option value={u} key={u}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label="Factor de ocupación (editable)"
            unit="m²/persona"
            value={factor}
            onValueChange={(v) => setFactor(v ?? NaN)}
          />
          <p>
            Usa área útil del ambiente indicado, sin mezclar usos. En asientos fijos cuenta las
            plazas; suma aforos de ambientes independientes.
          </p>
        </>
      )}
      {(tool === "aforo" || tool === "luz") && (
        <NumberField
          label="Área útil del ambiente"
          unit="m²"
          value={area}
          onValueChange={(v) => setArea(v ?? NaN)}
        />
      )}
      {tool === "sanitarios" && (
        <>
          <label>
            Uso
            <select
              className="input"
              value={fixtureUse}
              onChange={(e) => setFixtureUse(e.target.value as FixtureUse)}
            >
              {["oficina", "comercio", "restaurante"].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
          <div className="field-grid">
            <NumberField
              label="Población masculina"
              value={men}
              onValueChange={(v) => setMen(v ?? NaN)}
            />
            <NumberField
              label="Población femenina"
              value={women}
              onValueChange={(v) => setWomen(v ?? NaN)}
            />
          </div>
          <p>
            Estimación por grupo; I = inodoro, L = lavatorio, U = urinario. No incluye servicios
            independientes de personal, aparatos accesibles ni otros usos. Oficinas: hasta
            6/20/60/150 personas: 1/1/2/3 I y L, luego +1 por 60. Hasta 6: sin U; después U igual a
            I. Comercio/restaurante: hasta 50/100/150: 1/2/3 por aparato, luego +1 por 100. Tablas
            por verificar.
          </p>
        </>
      )}
      {tool === "luz" && (
        <>
          <p>
            Criterio de estudio inicial 10% de iluminación y 5% de ventilación; edita según uso y
            norma aplicable. No verifica patios, orientación ni obstrucciones. No aplica a
            ventilación mecánica.
          </p>
          <div className="field-grid">
            <NumberField
              label="Iluminación requerida"
              unit="% del piso"
              value={light}
              onValueChange={(v) => setLight(v ?? NaN)}
            />
            <NumberField
              label="Ventilación requerida"
              unit="% del piso"
              value={vent}
              onValueChange={(v) => setVent(v ?? NaN)}
            />
            <NumberField
              label="Superficie vidriada útil"
              unit="m²"
              value={glass}
              onValueChange={(v) => setGlass(v ?? NaN)}
            />
            <NumberField
              label="Apertura efectiva al exterior"
              unit="m²"
              value={opening}
              onValueChange={(v) => setOpening(v ?? NaN)}
            />
          </div>
        </>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <CalculatorResult
          eyebrow="RNE / POR VERIFICAR"
          main={main}
          details={details}
          checks={[]}
          warnings={["Resultado referencial. Revisa la norma vigente y los supuestos indicados."]}
          copyText={`TRAZZO · ${titles[tool]} (por verificar): ${main}. ${details}`}
        />
      )}
    </section>
  );
}
