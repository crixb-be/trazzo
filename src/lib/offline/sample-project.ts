import { PARTIDAS } from "@/data/partidas";
import {
  createDefaultFeeInput,
  defaultDeliverables,
  defaultSchedule,
  DEFAULT_CONDITIONS,
  PAYMENT_PRESETS,
} from "@/lib/calculators/fees";
import { recipePart } from "@/lib/calculators/room";
import { canCreateProject, type Plan } from "@/lib/plans/plans";
import { saveRecipeTakeoffs } from "./budgets";
import { saveProjectChecklist } from "./checklists";
import { db, SAMPLE_PROJECT_KEY } from "./db";
import { saveFeeQuote } from "./fee-quotes";
import { saveProject } from "./repositories";
import { scheduleSync } from "./sync";

const quantities = new Map([
  ["muro", 45],
  ["tarrajeo", 90],
  ["contrapiso", 60],
]);

export async function createSampleProject(plan: Plan = "free") {
  const local = db;
  if (!local) throw new Error("La base local no está disponible.");
  const project = await local.transaction(
    "rw",
    [
      local.projects,
      local.takeoffs,
      local.budgets,
      local.checklists,
      local.fee_quotes,
      local.project_links,
      local.outbox,
      local.meta,
    ],
    async () => {
      const marker = await local.meta.get(SAMPLE_PROJECT_KEY);
      const existing = marker ? await local.projects.get(marker.value) : undefined;
      if (existing) return existing;
      if (!canCreateProject(plan, await local.projects.count())) return null;

      const project = await saveProject({
        name: "Vivienda unifamiliar · Ejemplo",
        typology: "vivienda",
        location: "Lima",
        builtArea: 180,
        status: "activo",
        client: "Cliente de ejemplo",
      });
      const parts = PARTIDAS.flatMap((recipe) => {
        const metrado = quantities.get(recipe.id);
        return metrado === undefined ? [] : [recipePart(recipe, metrado)];
      });
      await saveRecipeTakeoffs(project.id, parts);
      await saveProjectChecklist(project.id, {
        checkedItems: ["ubicacion", "planos-arquitectura", "parametros"],
      });

      const input = { ...createDefaultFeeInput(), areaM2: project.builtArea ?? 180 };
      const preset = PAYMENT_PRESETS[0];
      await saveFeeQuote(
        {
          documentType: "cotizacion",
          projectName: project.name,
          clientName: project.client,
          clientDocument: "",
          location: project.location,
          signerName: "",
          signerDocument: "",
          input,
          deliverables: defaultDeliverables(input),
          schedule: defaultSchedule(input),
          payment: { presetId: preset.id, installments: preset.installments },
          conditions: DEFAULT_CONDITIONS,
        },
        { projectId: project.id },
      );

      await local.meta.put({ key: SAMPLE_PROJECT_KEY, value: project.id });
      return project;
    },
  );
  if (project) scheduleSync();
  return project;
}
