"use client";

import Link from "next/link";
import { useContext, useEffect, useRef, useState } from "react";
import { BookOpen, Check, Copy } from "@/components/ui/icons";
import { Button, CheckList, Card, toast } from "@/components/ui";
import { SaveToProject } from "@/components/ui/SaveToProject";
import { ShareResult } from "@/components/ui/ShareResult";
import { RNE_WARNING, type CalcCheck } from "@/lib/calculators/types";
import { cardForCalculator } from "@/lib/normativa/calculator-links";
import { calculatorSheet } from "@/lib/share/result-sheet";
import { CalculatorTabContext } from "./CalculatorTabContext";

export function CopyResultButton({
  text,
  copyLabel = "Copiar resultado",
  disabled = false,
}: {
  text: string;
  copyLabel?: string;
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const reset = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reset.current), []);

  async function copy(): Promise<void> {
    try {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const focus = document.activeElement;
        const field = document.createElement("textarea");
        field.value = text;
        field.readOnly = true;
        field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
        document.body.append(field);
        try {
          field.select();
          if (!document.execCommand("copy")) throw new Error("clipboard");
        } finally {
          field.remove();
          if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
        }
      }
      setCopied(true);
      toast("Resultado copiado.", "ok");
      window.clearTimeout(reset.current);
      reset.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      toast("No se pudo copiar el resultado.", "error");
    }
  }

  return (
    <Button size="sm" disabled={disabled} onClick={() => void copy()}>
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Copiado" : copyLabel}
    </Button>
  );
}

export function CalculatorResult({
  eyebrow,
  main,
  details,
  checks,
  warnings,
  copyText,
  copyLabel,
  disclaimer,
}: {
  eyebrow: string;
  main: string;
  details: string;
  checks: CalcCheck[];
  warnings: string[];
  copyText: string;
  copyLabel?: string;
  disclaimer?: string;
}) {
  const tab = useContext(CalculatorTabContext);
  const card = tab ? cardForCalculator(tab) : null;
  const visibleWarnings = warnings.filter((warning) => warning !== RNE_WARNING);
  const sheet = calculatorSheet({ eyebrow, main, details, checks, warnings, disclaimer });
  // The floating bar repeats the result card: it steps aside while that card is on
  // screen, so it never sits on top of the inputs next to the very same result.
  const probe = useRef<HTMLSpanElement>(null);
  const [cardVisible, setCardVisible] = useState(false);
  useEffect(() => {
    const card = probe.current?.parentElement;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCardVisible(Boolean(entry?.isIntersecting)),
      { threshold: 0.12 },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div
        className="calculator-result-bar"
        role="status"
        aria-live="polite"
        data-hidden={cardVisible ? "" : undefined}
      >
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <strong>{main}</strong>
          <small>{details}</small>
        </div>
        <span>{visibleWarnings.length ? "Revisar condiciones" : "Ver comprobaciones abajo"}</span>
      </div>
      <Card className="calculator-result">
        <span ref={probe} className="result-probe" aria-hidden="true" />
        <div className="result-header">
          <div className="eyebrow">{eyebrow}</div>
        </div>
        <strong className="result-main mono">{main}</strong>
        <p className="result-details">{details}</p>
        <CheckList checks={checks} />
        {visibleWarnings.map((warning) => (
          <p className="warning" key={warning}>
            {warning}
          </p>
        ))}
        <div className="calculator-result-actions">
          {card && (
            <Link href={"/normativa/" + card.slug} className="btn btn-sm">
              <BookOpen size={14} aria-hidden="true" /> Ver ficha {card.normCode}
            </Link>
          )}
          <CopyResultButton text={copyText} copyLabel={copyLabel} />
          <SaveToProject sheet={sheet} />
          <ShareResult sheet={sheet} diagramScope=".calculator-visual" />
        </div>
      </Card>
    </>
  );
}

export function CalculatorLoading() {
  return (
    <div className="state-panel">
      <div className="state-spinner" />
      <p>Preparando calculadora…</p>
    </div>
  );
}
