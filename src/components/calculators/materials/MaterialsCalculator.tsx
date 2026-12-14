"use client";
import { useState } from "react";
import Link from "next/link";
import { NumberField } from "@/components/ui";
import { MATERIALS } from "@/data/seed-rne";
import {
  DEFAULT_MATERIAL_INPUT,
  MATERIAL_MODES,
  YIELD_DATE,
  type MaterialMode,
  type MaterialInput,
} from "@/data/rendimientos";
import { computeMaterials } from "@/lib/calculators/materials/quantities";
import { useProjects } from "@/lib/offline/hooks";
import { db } from "@/lib/offline/db";
import { saveTakeoff } from "@/lib/offline/repositories";
import { SaveToProject } from "@/components/ui/SaveToProject";
import { ShareResult } from "@/components/ui/ShareResult";
import { materialsResultSheet } from "@/lib/share/workspace-sheets";
const fields: Record<string, [string, string]> = {
  area: ["Área neta", "m²"],
  thickness: ["Espesor", "m"],
  bags: ["Cemento por m³", "bolsas de 42.5 kg"],
  sand: ["Arena por m³", "m³"],
  stone: ["Piedra por m³", "m³"],
  mortarRatio: ["Arena por parte de cemento", "partes en volumen"],
  dryFactor: ["Factor de volumen seco", ""],
  tileLength: ["Largo de pieza", "m"],
  tileWidth: ["Ancho de pieza", "m"],
  adhesive: ["Pegamento", "kg/m²"],
  bagKg: ["Peso de bolsa de pegamento", "kg"],
  coverage: ["Rendimiento por mano", "m²/galón"],
  coats: ["Manos", ""],
  concretePerM2: ["Concreto por área de losa", "m³/m²"],
  roofBricks: ["Ladrillos de techo por área", "und/m²"],
  waste: ["Merma", "%"],
};
// Concreto, muros, tarrajeo y acero viven en «Dosificación y materiales en obra».
const FINISH_MODES = ["contrapiso", "ceramico", "porcelanato", "pintura", "losa"] as const;
type FinishMode = (typeof FINISH_MODES)[number] & MaterialMode;
const modeFields: Record<FinishMode, string[]> = {
  contrapiso: ["area", "thickness", "mortarRatio", "dryFactor"],
  ceramico: ["area", "tileLength", "tileWidth", "adhesive", "bagKg"],
  porcelanato: ["area", "tileLength", "tileWidth", "adhesive", "bagKg"],
  pintura: ["area", "coverage", "coats"],
  losa: ["area", "concretePerM2", "roofBricks", "bags", "sand", "stone"],
};
function inputFor(mode: FinishMode): MaterialInput {
  return {
    ...DEFAULT_MATERIAL_INPUT,
    thickness: mode === "contrapiso" ? 0.05 : DEFAULT_MATERIAL_INPUT.thickness,
    tileLength: mode === "porcelanato" ? 0.6 : 0.45,
    tileWidth: mode === "porcelanato" ? 0.6 : 0.45,
  };
}
export function MaterialsCalculator() {
  const [mode, setMode] = useState<FinishMode>("contrapiso");
  const [p, setP] = useState(() => inputFor("contrapiso"));
  const [project, setProject] = useState("");
  const projects = useProjects();
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState("");
  const [prices, setPrices] = useState<Record<string, number>>({});
  let error = "";
  let rows: ReturnType<typeof computeMaterials> = [];
  try {
    rows = computeMaterials(mode, p);
  } catch (e) {
    error = (e as Error).message;
  }
  const sheet =
    !error && rows.length
      ? materialsResultSheet({
          modeLabel: MATERIAL_MODES[mode],
          lines: rows.map((row) => {
            const material = MATERIALS.find((item) => item.code === row.code)!;
            return {
              name: material.name,
              quantity: row.quantity,
              unit: material.unit,
              pricePen: prices[row.code] ?? material.ref_price_pen,
            };
          }),
          notes: [
            `Rendimientos referenciales con fecha ${YIELD_DATE}.`,
            "Los precios son editables y referenciales; confirma la cotización local.",
          ],
        })
      : null;
  const signature = JSON.stringify([mode, p, project, prices]);
  async function send() {
    if (!db || error || !project || sending || sent === signature) return;
    setSending(true);
    try {
      await db.transaction("rw", [db.projects, db.takeoffs, db.outbox], async () => {
        if (!(await db!.projects.get(project))) throw new Error();
        for (const row of rows.filter((r) => r.quantity > 0)) {
          const m = MATERIALS.find((m) => m.code === row.code)!;
          const price = prices[row.code] ?? m.ref_price_pen;
          await saveTakeoff({
            projectId: project,
            partName: MATERIAL_MODES[mode] + " · " + m.name,
            materialCode: row.code,
            length: 0,
            width: 0,
            height: 0,
            quantity: row.quantity,
            wastePct: 0,
            source: "materiales",
            total: row.quantity,
            unitPricePen: price,
            subtotalPen: Math.round(row.quantity * price * 100) / 100,
          });
        }
      });
      setSent(signature);
      setNotice("Cantidades enviadas al metrado, con merma ya incluida.");
    } catch {
      setNotice("No se pudo guardar. Verifica que el proyecto exista e inténtalo de nuevo.");
    } finally {
      setSending(false);
    }
  }
  return (
    <section>
      <h2>Acabados y presupuesto</h2>
      <p>
        Rendimientos referenciales editables · {YIELD_DATE}. Precios del catálogo referenciales;
        confirma cotización local. La losa requiere diseño de mezcla y cálculo estructural. Se
        excluyen agua de amasado, acero de losa y encofrado.
      </p>
      <p className="small muted">
        Para concreto, muros de ladrillo, tarrajeo y acero usa{" "}
        <Link href="/calculadoras?tab=dosificacion">Dosificación y materiales en obra</Link>.
      </p>
      <label>
        Trabajo
        <select
          className="input"
          value={mode}
          onChange={(e) => {
            const m = e.target.value as FinishMode;
            setMode(m);
            setP(inputFor(m));
          }}
        >
          {FINISH_MODES.map((key) => (
            <option key={key} value={key}>
              {MATERIAL_MODES[key]}
            </option>
          ))}
        </select>
      </label>
      <div className="field-grid">
        {[...modeFields[mode], "waste"].map((key) => (
          <NumberField
            key={key}
            label={fields[key][0]}
            unit={fields[key][1]}
            value={p[key as keyof MaterialInput]}
            onValueChange={(v) => setP({ ...p, [key]: v ?? NaN })}
          />
        ))}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <h3>Materiales estimados (merma incluida)</h3>
          {rows.map((r) => {
            const m = MATERIALS.find((m) => m.code === r.code)!;
            return (
              <div className="card" key={r.code}>
                <strong>
                  {m.name}: {r.quantity.toFixed(3)} {m.unit}
                </strong>
                <NumberField
                  label={"Precio unitario · " + m.name}
                  unit="S/"
                  value={prices[r.code] ?? m.ref_price_pen}
                  onValueChange={(v) => setPrices({ ...prices, [r.code]: Math.max(0, v ?? 0) })}
                />
              </div>
            );
          })}
          {sheet && (
            <div className="hero-actions" aria-label="Acciones del resultado de materiales">
              <ShareResult sheet={sheet} />
              <SaveToProject sheet={sheet} />
            </div>
          )}
        </>
      )}
      <label>
        Proyecto de destino
        <select
          className="input"
          value={project}
          disabled={!projects}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">{projects ? "Selecciona proyecto" : "Cargando proyectos…"}</option>
          {projects?.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {projects?.length === 0 && <Link href="/metrados">Crear proyecto</Link>}
      <button
        className="btn btn-primary"
        disabled={
          !!error || !project || sending || sent === signature || !rows.some((r) => r.quantity > 0)
        }
        onClick={() => void send()}
      >
        Enviar a metrado
      </button>
      <p role="status">{notice}</p>
    </section>
  );
}
