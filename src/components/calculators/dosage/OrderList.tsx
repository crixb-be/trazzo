import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Button, Card, Input, confirmDialog, toast } from "@/components/ui";
import { ExternalLink, Trash2 } from "@/components/ui/icons";
import {
  ORDER_ROUNDING_NOTE,
  ORDER_TEXT_LIMIT,
  consolidateOrder,
  formatDosageNumber as format,
  formatMaterialQuantity,
  orderFingerprint,
  orderSummary,
  type ConsolidatedLine,
  type DosageState,
} from "@/lib/calculators/dosage";
import { MATERIALS } from "@/data/seed-rne";
import { useProjects } from "@/lib/offline/hooks";
import { isOrderSentToProject, sendOrderToProject } from "@/lib/offline/order-dispatch";
import { CopyResultButton } from "../CalculatorResult";

function OrderTable({ materials }: { materials: ConsolidatedLine[] }) {
  return (
    <div className="dos-order-table-wrap">
      <table className="dos-order-table" role="table" aria-label="Materiales consolidados">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              Material
            </th>
            <th role="columnheader" scope="col">
              Cantidad
            </th>
            <th role="columnheader" scope="col">
              Unidad
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {materials.map((line) => (
            <tr role="row" key={line.key}>
              <th role="rowheader" scope="row">
                {line.label}
              </th>
              <td role="cell">
                <span aria-hidden="true">Cantidad</span>
                <strong>{formatMaterialQuantity(line)}</strong>
              </td>
              <td role="cell">
                <span aria-hidden="true">Unidad</span>
                {line.unit}
                {line.kg !== undefined && <small className="muted">{format(line.kg, 1)} kg</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SendOrderToMetrado({ id, items }: { id: string; items: DosageState["order"]["items"] }) {
  const projects = useProjects();
  const [projectId, setProjectId] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const project = projects?.find(({ id }) => id === projectId);
  const fingerprint = useMemo(() => orderFingerprint(items), [items]);
  const alreadySent = useLiveQuery(
    async () => {
      if (!project) return false;
      try {
        return await isOrderSentToProject(project.id, items, MATERIALS);
      } catch {
        return false;
      }
    },
    [project?.id, fingerprint],
    false,
  );

  async function send() {
    if (!project || sending || alreadySent) return;
    setSending(true);
    setNotice(undefined);
    try {
      const result = await sendOrderToProject(project.id, items, MATERIALS);
      if (result.status === "empty") {
        setNotice({ text: "El pedido no tiene materiales para enviar.", error: true });
        return;
      }
      const { projectName } = result;
      if (result.status === "duplicate") {
        setNotice({
          text: `Este pedido ya se envió a «${projectName}». Modifica cantidades o partidas de la lista para enviarlo de nuevo.`,
          error: true,
        });
        return;
      }
      setNotice({ text: `Partidas enviadas a «${projectName}». Revisa precios en Metrados.` });
    } catch {
      setNotice({
        text: "No se pudieron enviar las partidas. Verifica el catálogo y que el proyecto exista.",
        error: true,
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="dos-metrado">
      <div className="dos-metrado-actions">
        {!projects ? (
          <p className="small muted">Cargando proyectos…</p>
        ) : projects.length === 0 ? (
          <Link href="/metrados">Crear proyecto</Link>
        ) : (
          <div className="field dos-metrado-project">
            <label htmlFor={id}>Proyecto</label>
            <select
              id={id}
              className="select"
              value={project?.id ?? ""}
              disabled={sending}
              onChange={(event) => {
                setProjectId(event.target.value);
                setNotice(undefined);
              }}
            >
              <option value="">Selecciona un proyecto</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <Button
          type="button"
          variant="primary"
          disabled={sending || !project || alreadySent}
          onClick={() => void send()}
        >
          <ExternalLink size={16} aria-hidden="true" />
          {sending ? "Enviando…" : "Enviar a metrado"}
        </Button>
      </div>
      <p className="small muted">
        Se envían cemento, agregados, ladrillo y acero con desperdicio incluido; el agua no se
        envía.
      </p>
      <p className={notice?.error ? "small field-error" : "small"} role="status">
        {notice?.text ?? (alreadySent ? "Estas partidas ya se enviaron a este proyecto." : "")}
      </p>
    </div>
  );
}

export function OrderList({
  id,
  order,
  onReferenceChange,
  onRemove,
  onClear,
}: {
  id: string;
  order: DosageState["order"];
  onReferenceChange: (value: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const [canShare, setCanShare] = useState(false);
  const { reference, items } = order;
  const materials = consolidateOrder(items);
  const text = orderSummary({ reference, items, date: new Date() });

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);

  async function share() {
    try {
      await navigator.share({ text });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast("No se pudo compartir el pedido.", "error");
      }
    }
  }

  async function clear() {
    const confirmed = await confirmDialog({
      title: "Vaciar lista de pedido",
      message: "Se eliminarán todas las partidas del pedido de obra.",
      confirmLabel: "Vaciar lista",
      danger: true,
    });
    if (confirmed) onClear();
  }

  return (
    <Card id={id} tabIndex={-1} className="dos-order" aria-labelledby={id + "-titulo"}>
      <h2 id={id + "-titulo"}>Lista de pedido de obra</h2>
      <div className="field dos-reference-field">
        <label htmlFor={id + "-referencia"}>Obra / referencia</label>
        <Input
          id={id + "-referencia"}
          value={reference}
          maxLength={ORDER_TEXT_LIMIT}
          onChange={(event) => onReferenceChange(event.target.value)}
        />
      </div>
      {items.length ? (
        <>
          <OrderTable materials={materials} />
          <p className="small muted dos-order-note">
            {ORDER_ROUNDING_NOTE} El agua de amasado figura en cada cálculo y no se incluye en el
            pedido.
          </p>
          <h3 className="eyebrow">Partidas</h3>
          <ol className="dos-order-items">
            {items.map((item, index) => (
              <li className="dos-order-item" key={item.id}>
                <div>
                  <strong>{item.label}</strong>
                  <p className="small muted">{item.detail}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="dos-icon-button"
                  aria-label={`Eliminar partida ${index + 1}: ${item.label}`}
                  onClick={() => onRemove(item.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="muted">
          Agrega cálculos para sumar cemento, arena, piedra, ladrillo y acero en un solo pedido.
        </p>
      )}
      <div className="dos-order-actions">
        <CopyResultButton text={text} copyLabel="Copiar pedido" disabled={!text} />
        {canShare && (
          <Button type="button" size="sm" disabled={!text} onClick={() => void share()}>
            <ExternalLink size={14} aria-hidden="true" /> Compartir
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!items.length}
          onClick={() => void clear()}
        >
          Vaciar lista
        </Button>
      </div>
      {items.length > 0 && <SendOrderToMetrado id={id + "-proyecto"} items={items} />}
    </Card>
  );
}
