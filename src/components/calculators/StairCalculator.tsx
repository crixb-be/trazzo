"use client";

import { useState } from "react";
import { DoorOpen } from "@/components/ui/icons";
import { Card, NumberField, Select } from "@/components/ui";
import { StairStep } from "@/components/svg-diagrams/StairStep";
import { computeStair, type StairInput } from "@/lib/calculators/stairs";
import { CalculatorResult } from "./CalculatorResult";

const activities = [
  { value: "vivienda", label: "Vivienda" },
  { value: "industria", label: "Industria" },
  { value: "oficinas", label: "Oficinas" },
  { value: "hospedaje", label: "Hospedaje" },
  { value: "comercio", label: "Comercio" },
  { value: "servicios", label: "Servicios comunales" },
  { value: "salud", label: "Salud" },
  { value: "educacion", label: "Educación" },
  { value: "transporte", label: "Transporte" },
  { value: "recreacion", label: "Recreación" },
] as const;

export function StairCalculator() {
  const [activity, setActivity] = useState<NonNullable<StairInput["activity"]>>("vivienda");
  const [floorHeight, setFloorHeight] = useState(2.7);
  const [width, setWidth] = useState(0.9);
  const [preferredTread, setPreferredTread] = useState<number | null>(null);
  const [activeField, setActiveField] = useState<"height" | "width" | "tread" | null>(null);
  const [use, setUse] = useState<"vivienda" | "evacuacion">("vivienda");
  const result = computeStair({
    floorHeight,
    activity,
    width,
    preferredTread: preferredTread ?? undefined,
    use,
  });

  return (
    <div className="calculator-layout">
      <Card className="calculator-inputs">
        <div className="eyebrow">Entrada / A.010</div>
        <h2>Escalera cómoda y verificable</h2>
        <p className="muted small">
          Unidades en metros. El tramo se divide automáticamente cuando supera 17 pasos.
        </p>
        <div className="field-grid">
          <Select
            className="select-wide"
            label="Actividad para el paso mínimo"
            value={activity}
            onChange={(event) => setActivity(event.target.value as typeof activity)}
            options={[...activities]}
          />
          <NumberField
            label="Altura piso a piso"
            unit="m"
            value={floorHeight}
            min={0}
            onFocus={() => setActiveField("height")}
            onBlur={() => setActiveField(null)}
            onValueChange={(value) => setFloorHeight(value ?? 0)}
          />
          <NumberField
            label="Ancho libre"
            unit="m"
            value={width}
            min={0}
            onFocus={() => setActiveField("width")}
            onBlur={() => setActiveField(null)}
            onValueChange={(value) => setWidth(value ?? 0)}
          />
          <NumberField
            label="Paso / Huella (p)"
            unit="m"
            hint="El mínimo depende de la actividad (A.010, art. 23.2.b)."
            value={preferredTread}
            min={0}
            onFocus={() => setActiveField("tread")}
            onBlur={() => setActiveField(null)}
            onValueChange={setPreferredTread}
          />
          <Select
            label="Tipo de escalera"
            className="select-wide"
            value={use}
            onChange={(event) => setUse(event.target.value as "vivienda" | "evacuacion")}
            options={[
              {
                value: "vivienda",
                label: activity === "vivienda" ? "General · 0.90 m" : "General · 1.20 m",
              },
              { value: "evacuacion", label: "Evacuación · 1.20 m" },
            ]}
          />
        </div>
        <div className="input-note">
          <DoorOpen size={15} /> El paso sugerido usa la regla de Blondel como criterio de diseño.
        </div>
      </Card>
      <div className="calculator-visual">
        <StairStep
          risers={result.values.risers}
          risersPerFlight={result.values.risersPerFlight}
          cp={result.values.riserHeight}
          p={result.values.tread}
          highlight={activeField ?? ""}
          width={width}
        />
        <CalculatorResult
          eyebrow="RESULTADO / A.010"
          main={result.values.risers + " contrapasos"}
          details={
            "cp " +
            result.values.riserHeight.toFixed(3) +
            " m · paso " +
            result.values.tread.toFixed(3) +
            " m · 2cp+p " +
            result.values.blondel.toFixed(3) +
            " m · " +
            result.values.flights +
            " tramo(s)"
          }
          checks={result.checks}
          warnings={result.warnings}
          copyText={
            "TRAZZO · Escalera A.010\n" +
            result.values.risers +
            " contrapasos · cp " +
            result.values.riserHeight.toFixed(3) +
            " m · paso " +
            result.values.tread.toFixed(3) +
            " m"
          }
        />
      </div>
    </div>
  );
}
