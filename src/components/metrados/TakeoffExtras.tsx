"use client";
import { useState } from "react";
import { db } from "@/lib/offline/db";
import { saveRecipeTakeoffs } from "@/lib/offline/budgets";
import { recipeBudgetUnit } from "@/data/apu-defaults";
import { PARTIDAS } from "@/data/partidas";
import { DEFAULT_SLAB_THICKNESS_CM, recipePart } from "@/lib/calculators/room";
import { NumberField } from "@/components/ui";
import { SlabThicknessField } from "./SlabThicknessField";
export function TakeoffExtras({ projectId }: { projectId: string }) {
  const [metrado, setMetrado] = useState(10),
    [recipe, setRecipe] = useState(0),
    [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [slabThicknessCm, setSlabThicknessCm] = useState<number>(DEFAULT_SLAB_THICKNESS_CM);
  const selected = PARTIDAS[recipe];
  const unit = recipeBudgetUnit(selected.id);
  // Same validation as when adding: an invalid area or thickness disables the button.
  let recipeError = "";
  try {
    recipePart(selected, metrado, slabThicknessCm);
  } catch (cause) {
    recipeError = cause instanceof Error ? cause.message : "Revisa los datos de la receta.";
  }
  async function addRecipe() {
    if (!db || busy || recipeError) return;
    setBusy(true);
    try {
      await saveRecipeTakeoffs(projectId, [recipePart(selected, metrado, slabThicknessCm)]);
      setNotice("Receta agregada. Ajusta rendimientos específicos en Calculadoras → Materiales.");
    } catch {
      setNotice("No se pudo agregar la receta.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card takeoff-extras">
      <h2>Partida con receta</h2>
      <p>
        Estimación referencial, merma de 5% incluida; precios editables en las partidas. Recetas de
        concreto y losa no sustituyen diseño estructural ni de mezcla.
      </p>
      <label>
        Receta
        <select className="input" value={recipe} onChange={(e) => setRecipe(+e.target.value)}>
          {PARTIDAS.map((p, i) => (
            <option value={i} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <NumberField
        label="Metrado de la partida"
        unit={unit}
        value={Number.isFinite(metrado) ? metrado : null}
        onValueChange={(v) => setMetrado(v ?? NaN)}
      />
      {selected.id === "contrapiso" && (
        <SlabThicknessField value={slabThicknessCm} onChange={setSlabThicknessCm} />
      )}
      {recipeError && <p role="status">{recipeError}</p>}
      <button className="btn" disabled={busy || !!recipeError} onClick={() => void addRecipe()}>
        Agregar receta al proyecto
      </button>
      <p role="status">{notice}</p>
    </section>
  );
}
