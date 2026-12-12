"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button, confirmDialog } from "@/components/ui";
import { Drop, Lightning } from "@/components/ui/icons";
import {
  DEFAULT_INSTALLATIONS_STATE,
  INSTALLATIONS_STORAGE_KEY,
  parseInstallationsState,
  serializeInstallationsState,
  type InstallationsState,
} from "@/lib/calculators/installations";
import { ElectricalPanel } from "./ElectricalPanel";
import { SanitaryPanel } from "./SanitaryPanel";

const TABS = [
  { id: "sanitarias", label: "Sanitarias (IS.010)", Icon: Drop },
  { id: "electricas", label: "Eléctricas (EM.010)", Icon: Lightning },
] as const;

function persist(state: InstallationsState): InstallationsState | null {
  try {
    const saved = { ...state, savedAt: new Date().toISOString() };
    localStorage.setItem(INSTALLATIONS_STORAGE_KEY, serializeInstallationsState(saved));
    return saved;
  } catch {
    return null;
  }
}

export function InstallationsCalculator() {
  const [state, setState] = useState(DEFAULT_INSTALLATIONS_STATE);
  const lastSaved = useRef(DEFAULT_INSTALLATIONS_STATE);
  const pending = useRef<InstallationsState | null>(null);
  const [resetVersion, setResetVersion] = useState(0);
  const id = useId();

  useEffect(() => {
    try {
      lastSaved.current = parseInstallationsState(localStorage.getItem(INSTALLATIONS_STORAGE_KEY));
      setState(lastSaved.current);
    } catch {
      // Local storage can be disabled, including in a native web view.
    }
    function flushPending() {
      if (!pending.current) return;
      persist(pending.current);
      pending.current = null;
    }
    window.addEventListener("pagehide", flushPending);
    return () => {
      window.removeEventListener("pagehide", flushPending);
      flushPending();
    };
  }, []);

  useEffect(() => {
    if (state === DEFAULT_INSTALLATIONS_STATE || state === lastSaved.current) return;
    pending.current = state;
    const timer = window.setTimeout(() => {
      if (pending.current !== state) return;
      pending.current = null;
      const saved = persist(state);
      if (!saved) return;
      lastSaved.current = saved;
      setState((current) => (current === state ? saved : current));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [state]);

  function selectTab(activeTab: InstallationsState["activeTab"]) {
    setState((current) => (current.activeTab === activeTab ? current : { ...current, activeTab }));
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const first = event.key === "Home";
    const last = event.key === "End";
    if (!first && !last && event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = first || (!last && state.activeTab === "electricas") ? TABS[0].id : TABS[1].id;
    selectTab(next);
    document.getElementById(id + "-" + next)?.focus();
  }

  async function reset() {
    const confirmed = await confirmDialog({
      title: "Nuevo cálculo",
      message:
        "Se restablecerán las entradas de instalaciones sanitarias y eléctricas de este dispositivo.",
      confirmLabel: "Restablecer",
    });
    if (confirmed) {
      setResetVersion((version) => version + 1);
      setState({ ...DEFAULT_INSTALLATIONS_STATE });
    }
  }

  return (
    <div className="inst-calculator">
      <div className="inst-toolbar">
        <div className="segmented inst-tabs" role="tablist" aria-label="Tipo de instalación">
          {TABS.map(({ id: tab, label, Icon }) => (
            <button
              key={tab}
              id={id + "-" + tab}
              type="button"
              role="tab"
              aria-selected={state.activeTab === tab}
              aria-controls={id + "-panel-" + tab}
              tabIndex={state.activeTab === tab ? 0 : -1}
              className={state.activeTab === tab ? "active" : ""}
              onClick={() => selectTab(tab)}
              onKeyDown={onTabKey}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <div className="inst-storage-status">
          {state.savedAt && (
            <p className="muted small">
              Guardado en este dispositivo ·{" "}
              <time dateTime={state.savedAt}>
                {new Date(state.savedAt).toLocaleTimeString("es-PE", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
              </time>
            </p>
          )}
          <Button type="button" size="sm" onClick={() => void reset()}>
            Nuevo cálculo
          </Button>
        </div>
      </div>
      {TABS.map(({ id: tab }) => (
        <div
          key={tab}
          id={id + "-panel-" + tab}
          role="tabpanel"
          aria-labelledby={id + "-" + tab}
          hidden={state.activeTab !== tab}
        >
          {state.activeTab === tab &&
            (tab === "sanitarias" ? (
              <SanitaryPanel
                key={resetVersion}
                input={state.sanitary}
                onChange={(sanitary) => setState((current) => ({ ...current, sanitary }))}
              />
            ) : (
              <ElectricalPanel
                key={resetVersion}
                input={state.electrical}
                onChange={(electrical) => setState((current) => ({ ...current, electrical }))}
              />
            ))}
        </div>
      ))}
    </div>
  );
}
