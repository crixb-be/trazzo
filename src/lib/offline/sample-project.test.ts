import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { budgetPartida, recipeBudgetKey } from "@/lib/projects/budget-schema";
import { db, SAMPLE_PROJECT_KEY } from "./db";
import { deleteProject, saveProject } from "./repositories";
import { createSampleProject } from "./sample-project";

vi.mock("./db", async (load) => {
  const actual = await load<typeof import("./db")>();
  return { ...actual, db: new actual.TrazzoDB("SampleProjectTests") };
});
vi.mock("./sync", () => ({ scheduleSync: vi.fn() }));

const database = db!;

beforeEach(async () => {
  await database.open();
});
afterEach(async () => {
  await database.delete();
});

describe("proyecto de ejemplo", () => {
  it("crea las recetas, el presupuesto, el checklist y la cotización en un solo proyecto", async () => {
    const [project, sameProject] = await Promise.all([
      createSampleProject(),
      createSampleProject(),
    ]);
    expect(project).toMatchObject({
      name: "Vivienda unifamiliar · Ejemplo",
      typology: "vivienda",
      location: "Lima",
      builtArea: 180,
      client: "Cliente de ejemplo",
    });
    expect(sameProject?.id).toBe(project?.id);
    expect(await database.projects.count()).toBe(1);
    const id = project!.id;
    const budget = await database.budgets.get({ projectId: id });
    const recipes = {
      [recipeBudgetKey("Albañilería", "Muro de ladrillo")]: { metrado: 45, unit: "m²" },
      [recipeBudgetKey("Revestimientos", "Tarrajeo")]: { metrado: 90, unit: "m²" },
      [recipeBudgetKey("Pisos", "Contrapiso (e\u00a0=\u00a05\u00a0cm)")]: {
        metrado: 60,
        unit: "m²",
      },
    };
    expect(budget?.items).toMatchObject(recipes);
    const takeoffs = await database.takeoffs.where("projectId").equals(id).toArray();
    expect(new Set(takeoffs.map((row) => budgetPartida(row).key))).toEqual(
      new Set(Object.keys(recipes)),
    );
    const checklist = await database.checklists.get({ projectId: id });
    expect(Object.keys(checklist?.checked ?? {})).toEqual([
      "ubicacion",
      "planos-arquitectura",
      "parametros",
    ]);
    const [quote] = await database.fee_quotes.toArray();
    expect(quote).toMatchObject({
      projectName: project?.name,
      clientName: project?.client,
      input: { areaM2: 180, typology: "vivienda-unifamiliar" },
    });
    expect(quote.totals.total).toBeGreaterThan(0);
    expect(await database.project_links.get(quote.id)).toEqual({
      quoteId: quote.id,
      projectId: id,
    });
    expect(await database.meta.get(SAMPLE_PROJECT_KEY)).toEqual({
      key: SAMPLE_PROJECT_KEY,
      value: id,
    });
    expect((await database.outbox.toArray()).map((item) => item.table)).toEqual([
      "projects",
      ...takeoffs.map(() => "takeoffs"),
      "budgets",
      "checklists",
      "fee_quotes",
    ]);

    await deleteProject(id);
    expect(await database.projects.get(id)).toBeUndefined();
    expect(await database.project_links.get(quote.id)).toBeUndefined();
    expect((await createSampleProject())?.id).not.toBe(id);
  });

  it("revierte todo si falla la cotización y permite reintentar", async () => {
    const fail = () => {
      throw new Error("Sin espacio");
    };
    database.fee_quotes.hook("creating", fail);
    try {
      await expect(createSampleProject()).rejects.toThrow();
      for (const table of [
        database.projects,
        database.takeoffs,
        database.budgets,
        database.checklists,
        database.fee_quotes,
        database.project_links,
        database.outbox,
        database.meta,
      ]) {
        expect(await table.count()).toBe(0);
      }
    } finally {
      database.fee_quotes.hook("creating").unsubscribe(fail);
    }
    await expect(createSampleProject()).resolves.toMatchObject({ builtArea: 180 });
  });

  it("respeta el límite de proyectos del plan", async () => {
    await saveProject({
      name: "Obra existente",
      typology: "vivienda",
      location: "Lima",
      status: "pausado",
    });
    expect(await createSampleProject("free")).toBeNull();
    expect(await database.projects.count()).toBe(1);
    expect(await createSampleProject("pro")).toMatchObject({ builtArea: 180 });
  });
});
