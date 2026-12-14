"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { Button, LoadingState, confirmDialog, toast } from "@/components/ui";
import { ClipboardText, Cube, LineSegments, PaintRoller, Wall } from "@/components/ui/icons";
import {
  DEFAULT_DOSAGE_STATE,
  DOSAGE_KINDS,
  ORDER_ITEM_LIMIT,
  createDosageOrderId,
  type DosageState,
  type OrderItem,
} from "@/lib/calculators/dosage";
import type { TrazzoDB } from "@/lib/offline/db";
import { loadDosageState, saveDosageState } from "@/lib/offline/dosage-state";
import { getActiveDatabase, subscribeWorkspace } from "@/lib/offline/workspace";
import { ConcretePanel } from "./ConcretePanel";
import { MasonryPanel } from "./MasonryPanel";
import { MortarPanel } from "./MortarPanel";
import { OrderList } from "./OrderList";
import { SteelPanel } from "./SteelPanel";

const TABS = [
  { id: "concreto", Icon: Cube },
  { id: "mortero", Icon: PaintRoller },
  { id: "albanileria", Icon: Wall },
  { id: "acero", Icon: LineSegments },
] as const;

const { concrete, mortar, masonry, steel } = DEFAULT_DOSAGE_STATE;
const DEFAULT_INPUTS = { concrete, mortar, masonry, steel };

export function DosageCalculator() {
  const local = useSyncExternalStore(subscribeWorkspace, getActiveDatabase, () => null);
  return local ? (
    <WorkspaceDosageCalculator key={local.name} local={local} />
  ) : (
    <LoadingState label="Cargando dosificación…" />
  );
}

function WorkspaceDosageCalculator({ local }: { local: TrazzoDB }) {
  const [state, setState] = useState(DEFAULT_DOSAGE_STATE);
  const [loading, setLoading] = useState(true);
  const lastSaved = useRef(DEFAULT_DOSAGE_STATE);
  const pending = useRef<{ local: TrazzoDB; state: DosageState } | null>(null);
  const saving = useRef<Promise<void> | undefined>(undefined);
  const [resetVersion, setResetVersion] = useState(0);
  const id = useId();
  const orderId = id + "-pedido";

  const flushPending = useCallback(() => {
    const write = pending.current;
    if (!write) return saving.current;
    pending.current = null;
    const saved = { ...write.state, savedAt: new Date().toISOString() };
    saving.current = saveDosageState(write.local, saved)
      .then(() => {
        lastSaved.current = saved;
        setState((current) => (current === write.state ? saved : current));
      })
      .catch(() => {
        // Local storage may be unavailable.
      });
    return saving.current;
  }, []);

  useEffect(() => {
    let active = true;
    void loadDosageState(local)
      .then((saved) => {
        if (!active) return;
        lastSaved.current = saved;
        setState(saved);
      })
      .catch(() => {
        if (active) toast("No se pudo abrir la dosificación guardada.", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    function flushWhenHidden() {
      if (document.visibilityState === "hidden") void flushPending();
    }
    const unsubscribe = subscribeWorkspace(flushPending);
    window.addEventListener("pagehide", flushPending);
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("pagehide", flushPending);
      document.removeEventListener("visibilitychange", flushWhenHidden);
      void flushPending();
    };
  }, [flushPending, local]);

  useEffect(() => {
    if (loading || state === lastSaved.current) return;
    pending.current = { local, state };
    const timer = window.setTimeout(flushPending, 400);
    return () => window.clearTimeout(timer);
  }, [flushPending, loading, local, state]);

  function selectTab(activeTab: DosageState["activeTab"]) {
    setState((current) => (current.activeTab === activeTab ? current : { ...current, activeTab }));
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = TABS.length - 1;
    let next: number;
    switch (event.key) {
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      case "ArrowLeft":
        next = index === 0 ? last : index - 1;
        break;
      case "ArrowRight":
        next = index === last ? 0 : index + 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const tab = TABS[next].id;
    selectTab(tab);
    document.getElementById(id + "-" + tab)?.focus();
  }

  async function reset() {
    const confirmed = await confirmDialog({
      title: "Nuevo cálculo",
      message: "Se restablecerán las entradas de concreto, mortero, albañilería y acero.",
      confirmLabel: "Restablecer",
    });
    if (confirmed) {
      setResetVersion((version) => version + 1);
      setState((current) => ({ ...current, ...DEFAULT_INPUTS }));
    }
  }

  function addItem(item: OrderItem) {
    if (state.order.items.length >= ORDER_ITEM_LIMIT) {
      toast("El pedido admite hasta 100 partidas.", "info");
      return;
    }
    const newId = state.order.id || createDosageOrderId();
    setState((current) =>
      current.order.items.length >= ORDER_ITEM_LIMIT
        ? current
        : {
            ...current,
            order: {
              ...current.order,
              id: current.order.id || newId,
              items: [...current.order.items, item],
            },
          },
    );
    toast("Agregado a la lista de pedido", "ok");
  }

  function removeItem(itemId: string) {
    setState((current) => ({
      ...current,
      order: { ...current.order, items: current.order.items.filter(({ id }) => id !== itemId) },
    }));
  }

  if (loading) return <LoadingState label="Cargando dosificación…" />;

  const panels = {
    concreto: (
      <ConcretePanel
        key={resetVersion}
        input={state.concrete}
        onChange={(concrete) => setState((current) => ({ ...current, concrete }))}
        onAdd={addItem}
      />
    ),
    mortero: (
      <MortarPanel
        key={resetVersion}
        input={state.mortar}
        onChange={(mortar) => setState((current) => ({ ...current, mortar }))}
        onAdd={addItem}
      />
    ),
    albanileria: (
      <MasonryPanel
        key={resetVersion}
        input={state.masonry}
        onChange={(masonry) => setState((current) => ({ ...current, masonry }))}
        onAdd={addItem}
      />
    ),
    acero: (
      <SteelPanel
        key={resetVersion}
        input={state.steel}
        onChange={(steel) => setState((current) => ({ ...current, steel }))}
        onAdd={addItem}
      />
    ),
  };

  return (
    <div className="dos-calculator">
      <div className="dos-toolbar">
        <div className="segmented dos-tabs" role="tablist" aria-label="Tipo de dosificación">
          {TABS.map(({ id: tab, Icon }, index) => (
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
              onKeyDown={(event) => onTabKey(event, index)}
            >
              <Icon size={18} aria-hidden="true" /> {DOSAGE_KINDS[tab]}
            </button>
          ))}
        </div>
        <div className="dos-toolbar-actions">
          <a
            className="chip dos-order-link"
            href={"#" + orderId}
            onClick={() => document.getElementById(orderId)?.focus({ preventScroll: true })}
          >
            <ClipboardText size={16} aria-hidden="true" /> Pedido · {state.order.items.length}
          </a>
          <Button type="button" size="sm" onClick={() => void reset()}>
            Nuevo cálculo
          </Button>
          {state.savedAt && (
            <p className="muted small dos-storage-status">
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
          {state.activeTab === tab && panels[tab]}
        </div>
      ))}
      <OrderList
        id={orderId}
        order={state.order}
        onReferenceChange={(reference) =>
          setState((current) => ({ ...current, order: { ...current.order, reference } }))
        }
        onRemove={removeItem}
        onClear={() =>
          setState((current) => ({ ...current, order: { ...current.order, id: "", items: [] } }))
        }
      />
    </div>
  );
}
