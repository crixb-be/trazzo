"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, ChevronDown, Info, XCircle } from "@/components/ui/icons";
import type { CalcCheck } from "@/lib/calculators/types";
import { formatMeterValue } from "@/lib/ui/format";

export interface CheckListProps {
  checks: CalcCheck[];
}

/** Formats check values without floating-point noise (0.18000000000000002 → 0.18). */
function formatValue(value: number | string, unit?: CalcCheck["unit"]): string {
  if (typeof value === "string") return value;
  return unit === "m" ? formatMeterValue(value) : String(Number(value.toFixed(3)));
}

function referenceHref(reference: string): string {
  const match = reference.match(/(?:(?:NTS|MINEDU) \d+|[A-Z]{1,3}\.\d{3})/);
  return match ? "/normativa?q=" + encodeURIComponent(match[0]) : "/normativa";
}

export function CheckList({ checks }: CheckListProps) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  if (checks.length === 0) {
    return <p className="muted small">No hay comprobaciones para mostrar.</p>;
  }
  const failed = checks.filter((check) => !check.informational && !check.pass);
  const total = checks.filter((check) => !check.informational).length;
  const collapsed = checks.filter((check) => check.informational || check.pass);

  return (
    <div className="check-list" aria-label="Comprobaciones normativas">
      <button
        type="button"
        className={"check-summary " + (failed.length ? "fail" : "pass")}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <span>
          {total ? total - failed.length + "/" + total + " cumple" : "Información de referencia"}
        </span>
        {failed.length > 0 ? (
          <span>
            · {failed.length} {failed.length === 1 ? "no cumple" : "no cumplen"}
          </span>
        ) : total > 0 ? (
          <Check size={16} aria-hidden="true" />
        ) : null}
        <ChevronDown size={16} aria-hidden="true" className={expanded ? "rotate" : ""} />
      </button>
      {failed.map((check) => (
        <CheckRow key={check.label} check={check} />
      ))}
      <div className="check-list-details" id={id} hidden={!expanded}>
        {collapsed.length ? (
          collapsed.map((check) => <CheckRow key={check.label} check={check} />)
        ) : (
          <p className="small muted">Todas las comprobaciones se muestran arriba.</p>
        )}
      </div>
    </div>
  );
}

function CheckRow({ check }: { check: CalcCheck }) {
  return (
    <div className={"check " + (check.informational ? "muted" : check.pass ? "pass" : "fail")}>
      {check.informational ? (
        <Info size={16} aria-label="Información" />
      ) : check.pass ? (
        <CheckCircle2 size={16} aria-label="Cumple" />
      ) : (
        <XCircle size={16} aria-label="No cumple" />
      )}
      <span>
        {check.label}
        <br />
        <span className="muted small mono">
          {check.informational
            ? formatValue(check.value, check.unit)
            : `valor ${formatValue(check.value, check.unit)} · límite ${formatValue(check.limit, check.unit)}`}
          {" · "}
          <Link href={referenceHref(check.ref)}>{check.ref}</Link>
        </span>
      </span>
    </div>
  );
}
