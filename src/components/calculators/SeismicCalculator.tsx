"use client";

import { useState } from "react";
import { Card, Chip, NumberField, Select } from "@/components/ui";
import { Compass, Cube } from "@/components/ui/icons";
import { seismic2026 } from "@/lib/calculators/seismic";
import { CalculatorResult } from "./CalculatorResult";

const zones = [1, 2, 3, 4] as const;
const soils = ["S0", "S1", "S2", "S3", "S4"] as const;
const usePresets = [
  { value: "1", label: "C · Comunes (1.00)" },
  { value: "1.3", label: "B · Importantes (1.30)" },
  { value: "1.5", label: "A2 · Esenciales (1.50)" },
];
const soilNote =
  "Para S2 y S3 se usan los valores sin Vs30 de las notas de las tablas 4 y 5. Con un Vs30 conocido corresponde revisar la interpolación.";
const scopeNote =
  "Usa la zona del Anexo II y el perfil del estudio de suelos. La calculadora no determina el suelo por ciudad ni certifica la admisibilidad del método estático o el diseño estructural.";

export function SeismicCalculator() {
  const [input, setInput] = useState<Parameters<typeof seismic2026>[0]>({
    zone: 4,
    soil: "S1",
    period: 0.5,
    U: 1,
    R0: 8,
    Ia: 1,
    Ip: 1,
    weight: 1000,
  });
  const [preset, setPreset] = useState("1");
  let result: ReturnType<typeof seismic2026> | undefined;
  let error = "";
  try {
    result = seismic2026(input);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Revisa los parámetros sísmicos.";
  }

  return (
    <div className="calculator-layout">
      <Card className="calculator-inputs input-stack">
        <div>
          <div className="eyebrow">Entrada / E.030-2026</div>
          <h2>Cortante basal estático</h2>
          <p className="muted small">{scopeNote}</p>
        </div>
        <section className="input-stack" aria-labelledby="seismic-site">
          <h3 className="eyebrow" id="seismic-site">
            Zona y suelo
          </h3>
          <div className="chip-row" role="group" aria-label="Zona sísmica">
            {zones.map((zone) => (
              <Chip
                key={zone}
                active={input.zone === zone}
                aria-pressed={input.zone === zone}
                onClick={() => setInput({ ...input, zone })}
              >
                <Compass
                  size={16}
                  aria-hidden="true"
                  className={input.zone === zone ? "text-accent" : undefined}
                />
                Zona {zone}
              </Chip>
            ))}
          </div>
          <div className="chip-row" role="group" aria-label="Perfil de suelo">
            {soils.map((soil) => (
              <Chip
                key={soil}
                active={input.soil === soil}
                aria-pressed={input.soil === soil}
                onClick={() => setInput({ ...input, soil })}
              >
                <Cube
                  size={16}
                  aria-hidden="true"
                  className={input.soil === soil ? "text-accent" : undefined}
                />
                {soil}
              </Chip>
            ))}
          </div>
          <p className="muted small">{soilNote}</p>
        </section>
        <section className="input-stack" aria-labelledby="seismic-building">
          <h3 className="eyebrow" id="seismic-building">
            Edificación
          </h3>
          <Select
            label="Preajuste de U (tabla 7)"
            options={usePresets}
            value={preset}
            onChange={(event) => {
              const value = event.target.value;
              setPreset(value);
              setInput({ ...input, U: Number(value) });
            }}
          />
          <div className="field-grid">
            {(
              [
                { key: "period", label: "Periodo fundamental T", unit: "s" },
                { key: "weight", label: "Peso sísmico P", unit: "kN" },
                { key: "U", label: "Factor de uso U (editable)" },
                { key: "R0", label: "Coeficiente básico R₀ (tabla 10)" },
                { key: "Ia", label: "Irregularidad en altura Ia" },
                { key: "Ip", label: "Irregularidad en planta Ip" },
              ] as const
            ).map(({ key, label, ...props }) => (
              <NumberField
                key={key}
                label={label}
                value={input[key]}
                min={0}
                onValueChange={(value) => setInput({ ...input, [key]: value ?? NaN })}
                {...props}
              />
            ))}
          </div>
        </section>
      </Card>
      <div className="calculator-visual">
        {result ? (
          <CalculatorResult
            eyebrow="Resultado / E.030-2026"
            main={`V = ${result.V.toFixed(2)} kN`}
            details={`Z = ${result.Z} · S = ${result.S} · TP = ${result.TP} s · TL = ${result.TL} s · C espectral = ${result.C.toFixed(3)} · C estático = ${result.Cstatic.toFixed(3)} · R = ${Number(result.R.toFixed(3))} · C/R = ${(result.Cstatic / result.R).toFixed(3)}`}
            checks={[
              {
                label: "C/R ≥ 0.11 para el cortante basal",
                pass: true,
                informational: true,
                value: Math.max(result.Cstatic / result.R, 0.11).toFixed(3) + " aplicado",
                limit: 0.11,
                ref: "E.030-2026 · art. 34",
              },
            ]}
            warnings={[
              "Sustenta U, R₀ y la regularidad. En categoría A1, revisa las condiciones de aislamiento de la tabla 7.",
              "Para T ≤ TP, el método estático usa C = 2.5. Verifica las condiciones del art. 33 y el régimen transitorio de la RM 183-2026-VIVIENDA.",
            ]}
            disclaimer={scopeNote + " " + soilNote}
            copyText={`E.030-2026 · V = ${result.V.toFixed(2)} kN · Z = ${result.Z} · S = ${result.S} · C estático = ${result.Cstatic.toFixed(3)} · R = ${Number(result.R.toFixed(3))}`}
          />
        ) : (
          <Card className="calculator-output">
            <p className="warning" role="alert">
              {error}
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
