"use client";

import { ArrowRight, Check, DoorOpen, Footprints, Lock } from "@/components/ui/icons";
import { Button, Card, Chip, NumberField, PaywallModal } from "@/components/ui";
import { useState } from "react";
import { computeEvacuationWidth, type EvacuationInput } from "@/lib/calculators/evacuation";
import { canUseProCards } from "@/lib/plans/plans";
import { useCurrentPlan } from "@/lib/plans/use-current-plan";
import { CalculatorResult } from "./CalculatorResult";

const elements = [
  { id: "puerta", label: "Puerta", Icon: DoorOpen },
  { id: "pasadizo", label: "Pasadizo", Icon: ArrowRight },
  { id: "escalera", label: "Escalera", Icon: Footprints },
] as const;

export function EvacuationCalculator() {
  const { plan } = useCurrentPlan();
  const [paywall, setPaywall] = useState(false);
  const [occupants, setOccupants] = useState(100);
  const [element, setElement] = useState<EvacuationInput["element"]>("puerta");
  const [toStair, setToStair] = useState(true);
  const [health, setHealth] = useState(false);
  const [office, setOffice] = useState(false);
  const [sprinklers, setSprinklers] = useState(false);
  const [distance, setDistance] = useState<number | null>(30);

  const result = computeEvacuationWidth({
    occupants,
    element,
    healthWithoutSprinklers: health && !sprinklers,
    officePassage: office,
    toEvacuationStair: toStair,
  });
  const distanceLimit = sprinklers ? 60 : 45;
  const distanceValid = distance !== null && Number.isFinite(distance) && distance >= 0;

  if (!canUseProCards(plan)) {
    return (
      <>
        <Card className="pro-calculator-card">
          <Lock size={22} className="text-accent" />
          <div>
            <div className="eyebrow">A.130 / Pro</div>
            <h2>Evacuación por ocupante</h2>
            <p className="muted">
              Calcula anchos de puertas, pasadizos y escaleras con el factor de ocupación.
            </p>
          </div>
          <Button variant="primary" onClick={() => setPaywall(true)}>
            Ver planes
          </Button>
        </Card>
        {paywall && <PaywallModal onClose={() => setPaywall(false)} />}
      </>
    );
  }

  return (
    <div className="calculator-layout">
      <Card className="calculator-inputs">
        <div className="eyebrow">Entrada / A.130</div>
        <h2>Ancho de evacuación</h2>
        <p className="muted small">
          Revisa el ancho por aforo y el recorrido hasta un medio seguro. Verifica también el número
          de salidas, la protección y las exigencias por uso.
        </p>
        <div className="input-stack">
          <div className="chip-row" role="group" aria-label="Componente de evacuación">
            {elements.map(({ id, label, Icon }) => (
              <Chip
                key={id}
                active={element === id}
                aria-pressed={element === id}
                onClick={() => setElement(id)}
              >
                <Icon
                  size={16}
                  className={element === id ? "text-accent" : undefined}
                  aria-hidden="true"
                />
                {label}
              </Chip>
            ))}
          </div>
          <div className="field-grid">
            <NumberField
              label="Ocupantes del piso o área servida"
              value={occupants}
              min={1}
              step={1}
              onValueChange={(value) => setOccupants(value ?? 0)}
            />
            <NumberField
              label="Recorrido horizontal hasta un medio seguro"
              unit="m"
              value={distance}
              min={0}
              onValueChange={setDistance}
            />
          </div>
          <div className="chip-row" role="group" aria-label="Condiciones del proyecto">
            {element === "puerta" && (
              <Chip active={toStair} aria-pressed={toStair} onClick={() => setToStair(!toStair)}>
                {toStair && <Check size={16} className="text-accent" aria-hidden="true" />} Entrega
                a escalera de evacuación
              </Chip>
            )}
            {element !== "pasadizo" && (
              <Chip active={health} aria-pressed={health} onClick={() => setHealth(!health)}>
                {health && <Check size={16} className="text-accent" aria-hidden="true" />} Centro de
                salud o asilo
              </Chip>
            )}
            {element === "pasadizo" && (
              <Chip active={office} aria-pressed={office} onClick={() => setOffice(!office)}>
                {office && <Check size={16} className="text-accent" aria-hidden="true" />} Pasaje de
                oficina que aporta al escape interior
              </Chip>
            )}
            <Chip
              active={sprinklers}
              aria-pressed={sprinklers}
              onClick={() => setSprinklers(!sprinklers)}
            >
              {sprinklers && <Check size={16} className="text-accent" aria-hidden="true" />} Con
              rociadores
            </Chip>
          </div>
          {element === "puerta" && !toStair && (
            <p className="muted small">
              Verifica también el ancho mínimo de la puerta según su uso.
            </p>
          )}
        </div>
      </Card>
      <CalculatorResult
        eyebrow="Resultado / A.130"
        main={result.ok ? result.values.width.toFixed(2) + " m" : "Entrada inválida"}
        details={
          result.ok
            ? `Factor ${result.values.factor} m/persona · mínimo ${result.values.minimumWidth.toFixed(2)} m. Las puertas y pasadizos se redondean hacia arriba en módulos de 0.60 m.`
            : "Ingresa una cantidad entera de ocupantes."
        }
        checks={[
          ...result.checks,
          {
            label: "Recorrido horizontal",
            unit: "m",
            value: distanceValid ? distance : "Entrada inválida",
            limit: distanceLimit,
            pass: distanceValid && distance <= distanceLimit,
            ref: "A.130 · arts. 26–27",
          },
        ]}
        warnings={[
          ...result.warnings,
          "Los riesgos especiales requieren sustento específico según NFPA 101.",
        ]}
        copyText={
          result.ok
            ? `Ancho de ${element}: ${result.values.width.toFixed(2)} m · A.130 arts. 22–24. Límite general de recorrido: ${distanceLimit} m.`
            : result.warnings[0]
        }
      />
    </div>
  );
}
