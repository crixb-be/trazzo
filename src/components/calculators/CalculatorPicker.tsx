"use client";

import { ChevronDown, Search } from "@/components/ui/icons";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import {
  CALCULATOR_GROUPS,
  CALCULATOR_TABS,
  parseRecentCalculators,
  recordRecentCalculator,
  RECENT_CALCULATORS_KEY,
} from "@/lib/calculators/picker";
import type { CalculatorTab } from "@/lib/calculators/types";
import { normalize } from "@/lib/search/normalize";

export function CalculatorPicker({
  activeTab,
  params,
}: {
  activeTab: CalculatorTab;
  params: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<CalculatorTab[]>([]);
  const current = CALCULATOR_TABS.find(({ id }) => id === activeTab);

  useEffect(() => {
    let next = [activeTab];
    try {
      next = recordRecentCalculator(
        parseRecentCalculators(localStorage.getItem(RECENT_CALCULATORS_KEY)),
        activeTab,
      );
      localStorage.setItem(RECENT_CALCULATORS_KEY, JSON.stringify(next));
    } catch {
      // The picker remains usable when local storage is unavailable.
    }
    setRecent(next);
    setOpen(false);
  }, [activeTab]);

  const matchingTabs = CALCULATOR_TABS.filter(({ label }) =>
    normalize(label).includes(normalize(query)),
  );
  const groups = [{ label: "Recientes", ids: recent }, ...CALCULATOR_GROUPS];

  return (
    <div className="calculator-navigation calculator-picker">
      <button
        type="button"
        className="btn calculator-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={"Calculadora: " + current?.label}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <span>{current?.label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <Modal
          className="calculator-picker-panel"
          title="Elegir calculadora"
          onClose={() => setOpen(false)}
        >
          <div className="search-box">
            <Search size={17} aria-hidden="true" />
            <input
              className="input"
              data-initial-focus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              type="search"
              aria-label="Buscar calculadora"
              placeholder="Buscar calculadora…"
            />
          </div>
          <nav className="calculator-picker-options" aria-label="Calculadoras">
            {groups.map(({ label, ids }) => {
              const tabs = ids.flatMap((id) => matchingTabs.filter((tab) => tab.id === id));
              if (!tabs.length) return null;
              return (
                <section key={label} aria-label={label}>
                  <h3 className="eyebrow">{label}</h3>
                  {tabs.map((tab) => {
                    const href = new URLSearchParams(params);
                    href.set("tab", tab.id);
                    return (
                      <Link
                        key={tab.id}
                        href={"/calculadoras?" + href}
                        scroll={false}
                        aria-current={activeTab === tab.id ? "page" : undefined}
                        onClick={() => setOpen(false)}
                      >
                        {tab.label}
                      </Link>
                    );
                  })}
                </section>
              );
            })}
            {!matchingTabs.length && (
              <p className="muted" role="status">
                No hay calculadoras con ese nombre.
              </p>
            )}
          </nav>
        </Modal>
      )}
    </div>
  );
}
