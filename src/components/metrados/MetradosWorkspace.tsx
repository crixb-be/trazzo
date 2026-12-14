"use client";

import { projectStatusLabel, projectTypologyLabel } from "@/lib/projects/labels";
import {
  Check,
  Cloud,
  Download,
  FileText,
  FileXls,
  HardDrive,
  Plus,
  Trash2,
} from "@/components/ui/icons";
import type { jsPDF } from "jspdf";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, confirmDialog, EmptyState, PaywallModal, toast } from "@/components/ui";
import { MATERIALS } from "@/data/seed-rne";
import { budgetSummaryRows, computeBudget } from "@/lib/calculators/budget";
import { formatPen } from "@/lib/calculators/fees";
import {
  buildBudgetExcel,
  budgetColumns,
  budgetLineCells,
  budgetMaterialColumns,
  budgetMaterialRows,
  budgetMaterialsTitle,
  csvCells,
  scheduleHeaders,
  scheduleNote,
} from "@/lib/projects/budget-export";
import { budgetPartida, migrateBudgetItems } from "@/lib/projects/budget-schema";
import { downloadFile, shareOrDownloadFile } from "@/lib/share/share-file";
import { chapterFor, computeProjectTotals, shoppingList } from "@/lib/calculators/takeoff";
import { LoadingState } from "@/components/ui/LoadingState";
import {
  db,
  nextUpdatedAt,
  type Project,
  type ProjectBudget,
  type Takeoff,
} from "@/lib/offline/db";
import {
  useMaterials,
  useProjectBudget,
  useProjects,
  useTakeoffs,
  useSyncStatus,
} from "@/lib/offline/hooks";
import {
  clearActiveProject,
  getActiveProjectId,
  setActiveProject,
} from "@/lib/projects/active-project";
import { ProjectHub } from "./ProjectHub";
import {
  deleteProject,
  deleteTakeoff,
  enqueue,
  saveProject,
  saveTakeoff,
  StaleTakeoffError,
} from "@/lib/offline/repositories";
import { describeSyncResult, syncNow as runSync } from "@/lib/offline/sync";
import { canCreateProject, canExportPdf } from "@/lib/plans/plans";
import { useCurrentPlan } from "@/lib/plans/use-current-plan";
import { ProjectBudgetSection } from "./ProjectBudgetSection";
import { ProjectOverview } from "./ProjectOverview";
import { ProjectChecklist } from "./ProjectChecklist";
import { ProjectDocuments } from "./ProjectDocuments";
import { useLegacyChecklistMigration } from "@/lib/studio/use-checklist-migration";
import { QuickRoomGenerator } from "./QuickRoomGenerator";
import { TakeoffExtras } from "./TakeoffExtras";
import { ProjectDialog, ProjectList, type ProjectForm } from "./ProjectList";
import { SampleProjectButton } from "./SampleProjectButton";
import { TakeoffTable, type TakeoffDraft } from "./TakeoffTable";

const emptyDraft: TakeoffDraft = {
  partName: "",
  materialCode: MATERIALS[0]?.code ?? "",
  length: 1,
  width: 1,
  height: 1,
  quantity: 1,
  wastePct: MATERIALS[0]?.default_waste_pct ?? 5,
  unitPricePen: MATERIALS[0]?.ref_price_pen ?? 0,
};

const projectTabs = [
  ["resumen", "Resumen y etapas", "Resumen"],
  ["metrados", "Metrados y presupuesto", "Presupuesto"],
  ["vinculos", "Cálculos y bitácora", "Bitácora"],
  ["expediente", "Expediente", "Expediente"],
] as const;

const syncAgeFormat = new Intl.RelativeTimeFormat("es-PE");

function formatSyncAge(timestamp: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(timestamp)) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "ahora";
  if (minutes < 60) return syncAgeFormat.format(-minutes, "minute");
  if (minutes < 1440) return syncAgeFormat.format(-Math.floor(minutes / 60), "hour");
  return syncAgeFormat.format(-Math.floor(minutes / 1440), "day");
}

export function MetradosWorkspace() {
  const loadedProjects = useProjects();
  useLegacyChecklistMigration(loadedProjects?.length);
  const tabs = useRef<HTMLElement>(null);
  const projects = loadedProjects ?? [];
  const materials = useMaterials();
  const searchParams = useSearchParams();
  const sync = useSyncStatus();
  const lastSync =
    sync.configured && sync.signedIn && !sync.accountMismatch && !sync.pending && !sync.error
      ? sync.lastSync
      : null;
  const [syncClock, setSyncClock] = useState(0);
  const selectedId = searchParams.get("project");
  const tab = projectTabs.find(([id]) => id === searchParams.get("tab"))?.[0] ?? "resumen";
  const [editor, setEditor] = useState<{ projectId: string; draft: TakeoffDraft }>();
  const [projectDialog, setProjectDialog] = useState<{ project: Project | null }>();
  const [paywall, setPaywall] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingMetrado, setExportingMetrado] = useState(false);
  const { plan } = useCurrentPlan();

  const activeProject =
    projects.find((project) => project.id === selectedId) ?? projects[0] ?? null;
  const activeId = activeProject?.id ?? "";
  const projectTakeoffs = useTakeoffs(activeId);
  const budget = useProjectBudget(activeId);
  const takeoffs = useMemo(
    () => projectTakeoffs.filter((row) => row.projectId === activeId),
    [projectTakeoffs, activeId],
  );
  const catalog = materials.length ? materials : MATERIALS;
  const draft = editor?.projectId === activeId ? editor.draft : emptyDraft;
  const setDraft = (draft: TakeoffDraft) => setEditor({ projectId: activeId, draft });

  function projectHref(projectId: string | null, panel = tab) {
    const params = new URLSearchParams(searchParams.toString());
    if (projectId) params.set("project", projectId);
    else params.delete("project");
    params.set("tab", panel);
    params.delete("documento");
    return "/metrados?" + params.toString();
  }

  function selectProject(id: string | null) {
    setEditor(undefined);
    if (id) setActiveProject(id);
    window.history.replaceState(null, "", projectHref(id));
  }

  useEffect(() => {
    if (activeId) setActiveProject(activeId);
    setEditor((current) => (current && current.projectId !== activeId ? undefined : current));
  }, [activeId]);

  useEffect(() => {
    if (!lastSync) return;
    const refresh = () => setSyncClock(Date.now());
    refresh();
    const interval = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(interval);
  }, [lastSync]);

  useEffect(() => {
    const nav = tabs.current;
    const selected = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && selected && nav.scrollWidth > nav.clientWidth) {
      nav.scrollLeft = selected.offsetLeft - nav.clientLeft;
    }
  }, [tab, activeId]);

  const totalLines = useMemo(
    () =>
      takeoffs.map((takeoff) => {
        const material = catalog.find((item) => item.code === takeoff.materialCode);

        return {
          materialCode: takeoff.materialCode,
          unit: material?.unit ?? "und",
          quantity: takeoff.quantity,
          total: takeoff.total,
          subtotalPen: takeoff.subtotalPen,
          unitPrice: takeoff.unitPricePen ?? material?.ref_price_pen ?? 0,
        };
      }),
    [catalog, takeoffs],
  );
  const totals = computeProjectTotals(totalLines);
  const builtArea = activeProject?.builtArea;
  const budgetResult = useMemo(
    () => computeBudget(takeoffs, budget, builtArea, catalog),
    [takeoffs, budget, builtArea, catalog],
  );

  function openNewProject() {
    if (!canCreateProject(plan, projects.length)) setPaywall(true);
    else setProjectDialog({ project: null });
  }

  async function saveProjectDetails(input: ProjectForm) {
    const editing = projectDialog?.project;
    const project = await saveProject(editing ? { ...input, id: editing.id } : input);
    if (!editing) selectProject(project.id);
  }

  async function duplicateProject() {
    if (!canCreateProject(plan, projects.length)) {
      setPaywall(true);
      return;
    }
    const localDb = db;
    if (!activeProject || !localDb || duplicating) return;
    setDuplicating(true);
    try {
      const { name, location, typology, status, client, clientId, builtArea } = activeProject;
      const copy = await localDb.transaction(
        "rw",
        [localDb.projects, localDb.takeoffs, localDb.budgets, localDb.outbox],
        async () => {
          const project = await saveProject({
            name: name + " (copia)",
            location,
            typology,
            status,
            client,
            clientId,
            builtArea,
          });
          const lines = await localDb.takeoffs
            .where("projectId")
            .equals(activeProject.id)
            .toArray();
          const sourceBudget = await localDb.budgets.get({ projectId: activeProject.id });
          const keys = new Map<string, string>();
          for (const line of lines) {
            const duplicated = await saveTakeoff({
              ...line,
              id: undefined,
              projectId: project.id,
              sourceRef: undefined,
            });
            keys.set(budgetPartida(line).key, budgetPartida(duplicated).key);
          }
          if (sourceBudget) {
            const copy: ProjectBudget = {
              ...sourceBudget,
              id: project.id,
              projectId: project.id,
              items: Object.fromEntries(
                Object.entries(migrateBudgetItems(sourceBudget.items, lines)).map(([key, item]) => [
                  keys.get(key) ?? key,
                  item,
                ]),
              ),
              updatedAt: nextUpdatedAt(project.updatedAt),
              syncState: "pending",
            };
            await localDb.budgets.put(copy);
            await enqueue("budgets", "upsert", copy, copy.updatedAt);
          }
          return project;
        },
      );
      selectProject(copy.id);
      toast("Proyecto duplicado.", "ok");
    } catch {
      toast("No se pudo duplicar el proyecto.", "error");
    } finally {
      setDuplicating(false);
    }
  }

  async function removeProject(project: Project): Promise<void> {
    const confirmed = await confirmDialog({
      title: "¿Eliminar " + project.name + "?",
      message: "Se borrarán el proyecto y todas sus partidas. No se puede deshacer.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!confirmed) return;

    await deleteProject(project.id);
    if (getActiveProjectId() === project.id) clearActiveProject();
    if (project.id === activeId) selectProject(null);
  }

  async function saveDraft(line: Omit<Parameters<typeof saveTakeoff>[0], "projectId">) {
    if (!activeProject || (line.id && editor?.projectId !== activeId)) return false;
    try {
      await saveTakeoff({ ...line, projectId: activeId });
      const material = catalog.find((item) => item.code === line.materialCode);
      if (material)
        setEditor((current) =>
          current?.projectId === activeId && current.draft === draft
            ? {
                projectId: activeId,
                draft: {
                  ...emptyDraft,
                  materialCode: material.code,
                  wastePct: material.default_waste_pct,
                  unitPricePen: material.ref_price_pen,
                },
              }
            : current,
        );
      toast(line.id ? "Cambios guardados." : "Partida agregada.", "ok");
      return true;
    } catch (error) {
      if (error instanceof StaleTakeoffError) {
        setEditor((current) =>
          current?.projectId === activeId && current.draft === draft ? undefined : current,
        );
        toast("La partida ya no está disponible en este proyecto.");
      } else {
        toast("No se pudo guardar la partida.", "error");
      }
      return false;
    }
  }

  function editTakeoff(takeoff: Takeoff): void {
    setDraft({
      id: takeoff.id,
      partName: takeoff.partName,
      materialCode: takeoff.materialCode,
      length:
        ["m2", "m3"].includes(catalog.find((m) => m.code === takeoff.materialCode)?.unit ?? "") &&
        takeoff.length === 0
          ? takeoff.quantity
          : takeoff.length,
      width: takeoff.width || 1,
      height: takeoff.height || 1,
      quantity: takeoff.quantity,
      wastePct: takeoff.wastePct,
      unitPricePen:
        takeoff.unitPricePen ??
        catalog.find((item) => item.code === takeoff.materialCode)?.ref_price_pen ??
        0,
    });
  }

  async function removeTakeoff(takeoff: Takeoff): Promise<void> {
    const confirmed = await confirmDialog({
      title: "¿Eliminar la partida " + takeoff.partName + "?",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!confirmed) return;

    await deleteTakeoff(takeoff.id);
  }

  function exportCsv(): void {
    if (!activeProject || !takeoffs.length) return;

    const takeoffHeader = [
      "Partida",
      "Material",
      "Unidad",
      "Largo",
      "Ancho",
      "Alto",
      "Cantidad",
      "Desperdicio",
      "Precio unitario",
      "Total",
      "Subtotal PEN",
    ];
    const takeoffRows = takeoffs.map((takeoff) => {
      const material = catalog.find((item) => item.code === takeoff.materialCode);

      return [
        takeoff.partName,
        material?.name ?? takeoff.materialCode,
        material?.unit ?? "",
        takeoff.length.toFixed(2),
        takeoff.width.toFixed(2),
        takeoff.height.toFixed(2),
        takeoff.quantity.toFixed(2),
        takeoff.wastePct + "%",
        (takeoff.unitPricePen ?? material?.ref_price_pen ?? 0).toFixed(2),
        takeoff.total.toFixed(2),
        takeoff.subtotalPen.toFixed(2),
      ];
    });
    const content = csvCells([
      budgetColumns.map(({ header }) => header),
      ...budgetResult.lines.map(budgetLineCells),
      [],
      ["Resumen del presupuesto", "S/"],
      ...budgetSummaryRows(budgetResult.totals),
      [],
      [budgetMaterialsTitle],
      budgetMaterialColumns.map(({ header }) => header),
      ...budgetMaterialRows(budgetResult),
      [],
      ["Detalle de metrados"],
      takeoffHeader,
      ...takeoffRows,
    ]);
    downloadFile(
      new Blob([content], { type: "text/csv;charset=utf-8" }),
      activeProject.name.replaceAll(" ", "-").toLowerCase() + "-metrados.csv",
    );
  }

  async function exportExcel(): Promise<void> {
    if (!activeProject || !takeoffs.length || exportingExcel) return;
    setExportingExcel(true);
    try {
      const xlsx = await buildBudgetExcel(budgetResult);
      downloadFile(
        new Blob([xlsx], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        activeProject.name.replaceAll(" ", "-").toLowerCase() + "-presupuesto.xlsx",
      );
    } catch {
      toast("No se pudo exportar el presupuesto a Excel.", "error");
    } finally {
      setExportingExcel(false);
    }
  }

  async function exportMetrado(): Promise<void> {
    if (!activeProject || !takeoffs.length || exportingMetrado) return;
    setExportingMetrado(true);
    try {
      const { buildMetradoExcel, buildMetradoSheetModel, metradoFileName } =
        await import("@/lib/projects/metrado-export");
      const bytes = await buildMetradoExcel(
        buildMetradoSheetModel({
          project: activeProject,
          takeoffs,
          materials: catalog,
          date: new Date(),
        }),
      );
      const outcome = await shareOrDownloadFile(
        new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        metradoFileName(activeProject.name),
        "Hoja de metrados",
      );
      if (outcome !== "cancelled") toast("Hoja de metrados lista.");
    } catch {
      toast("No se pudo exportar la hoja de metrados.", "error");
    } finally {
      setExportingMetrado(false);
    }
  }

  async function exportPdf(): Promise<void> {
    if (!activeProject || !takeoffs.length) return;

    const watermark = !canExportPdf(plan);
    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const pdf = new jsPDF();
    pdf.setFontSize(18);
    pdf.text("TRAZZO", 14, 18);
    pdf.setFontSize(11);
    pdf.text("Metrado referencial", 14, 26);
    pdf.setFontSize(9);
    pdf.text(activeProject.name, 14, 34);
    pdf.text(activeProject.location || "Sin ubicación", 14, 40);

    function sectionStart(title: string) {
      const lastY =
        (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 40;
      const needsPage = lastY + 35 > pdf.internal.pageSize.getHeight();
      if (needsPage) pdf.addPage();
      const y = needsPage ? 18 : lastY + 12;
      pdf.setFontSize(10);
      pdf.text(title, 14, y);
      return y + 4;
    }

    const tableStyle = {
      styles: { fontSize: 8 },
      headStyles: { fillColor: [212, 163, 89] as [number, number, number] },
    };
    autoTable(pdf, {
      ...tableStyle,
      startY: sectionStart("Análisis de precios unitarios"),
      head: [
        [
          "Partida",
          "Capítulo",
          "Metrado",
          "Und.",
          "Materiales / und.",
          "Mano de obra / und.",
          "Equipo y herr. / und.",
          "Precio unitario",
          "Parcial",
        ],
      ],
      body: budgetResult.lines.map((line) => [
        line.name,
        line.chapter,
        line.metrado?.toLocaleString("es-PE", { maximumFractionDigits: 3 }) ?? "—",
        line.unit,
        ...[
          line.materialUnit,
          line.laborUnit,
          line.equipmentAndToolsUnit,
          line.unitTotal,
          line.partial,
        ].map((amount) => (amount === null ? "—" : formatPen(amount))),
      ]),
    });
    autoTable(pdf, {
      ...tableStyle,
      startY: sectionStart(budgetMaterialsTitle),
      head: [budgetMaterialColumns.map(({ header }) => header)],
      body: budgetMaterialRows(budgetResult).map(
        ([name, chapter, material, quantity, unit, cost]) => [
          name,
          chapter,
          material,
          quantity.toLocaleString("es-PE", { maximumFractionDigits: 3 }),
          unit,
          formatPen(cost),
        ],
      ),
    });
    autoTable(pdf, {
      ...tableStyle,
      startY: sectionStart("Detalle de metrados"),
      head: [
        ["Partida", "Material", "Und.", "Cantidad", "Desperd.", "P. unit.", "Total", "Subtotal S/"],
      ],
      body: takeoffs.map((takeoff) => {
        const material = catalog.find((item) => item.code === takeoff.materialCode);
        return [
          budgetPartida(takeoff).name,
          material?.name ?? takeoff.materialCode,
          material?.unit ?? "",
          takeoff.quantity.toFixed(2),
          takeoff.wastePct.toFixed(1) + "%",
          formatPen(takeoff.unitPricePen ?? material?.ref_price_pen ?? 0),
          takeoff.total.toFixed(2),
          formatPen(takeoff.subtotalPen),
        ];
      }),
      foot: [["", "", "", "", "", "", "TOTAL", formatPen(totals.grandTotal)]],
    });
    autoTable(pdf, {
      ...tableStyle,
      startY: sectionStart("Resumen del presupuesto"),
      head: [["Concepto", "Importe"]],
      body: budgetSummaryRows(budgetResult.totals).map(([label, amount]) => [
        label,
        amount === null ? "Por calcular" : formatPen(amount),
      ]),
    });
    autoTable(pdf, {
      ...tableStyle,
      startY: sectionStart("Cronograma valorizado"),
      head: [scheduleHeaders],
      body: budgetResult.schedule.map((period) => [
        String(period.month),
        formatPen(period.amount),
        formatPen(period.accumulated),
        period.accumulatedPct.toFixed(2) + " %",
      ]),
    });
    const noteY = sectionStart(scheduleNote);
    pdf.setFontSize(8);
    pdf.text(
      "Precios referenciales Lima 2026. Verifica precios y rendimientos en obra.",
      14,
      noteY + 2,
    );
    if (watermark) {
      const pages = pdf.getNumberOfPages();
      for (let page = 1; page <= pages; page += 1) {
        pdf.setPage(page);
        pdf.setTextColor(200, 200, 200);
        pdf.setFontSize(46);
        pdf.text("TRAZZO GRATIS", 105, 160, { align: "center", angle: 35 });
      }
      pdf.setTextColor(0, 0, 0);
    }
    pdf.save(activeProject.name.replaceAll(" ", "-").toLowerCase() + "-metrados.pdf");
  }

  async function syncNow(): Promise<void> {
    toast(describeSyncResult(await runSync()));
  }

  if (loadedProjects === undefined) return <LoadingState label="Cargando proyectos…" />;

  return (
    <div className="metrados-page">
      <header className="page-intro">
        {activeProject ? (
          <>
            <p className="eyebrow project-page-label">Proyectos de obra</p>
            <div className="project-sync-status">
              <span role="status">
                {lastSync ? (
                  <Cloud size={15} aria-hidden="true" />
                ) : (
                  <HardDrive size={15} aria-hidden="true" />
                )}
                {lastSync
                  ? "Sincronizado · " + formatSyncAge(lastSync, syncClock)
                  : "Guardado en este dispositivo"}
              </span>
              {sync.signedIn && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!sync.online || sync.syncing || sync.accountMismatch}
                  onClick={() => void syncNow()}
                >
                  {sync.syncing ? "Sincronizando…" : "Sincronizar"}
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <h1 className="page-title" id="projects-heading">
              Proyectos de obra
            </h1>
            <p className="lead">Organiza el expediente de cada obra.</p>
          </>
        )}
      </header>
      <div className={"metrados-layout" + (activeProject ? "" : " metrados-empty")}>
        {activeProject && (
          <ProjectList
            projects={projects}
            selectedId={activeProject?.id ?? null}
            onSelect={selectProject}
            onCreate={openNewProject}
            onEdit={(project) => setProjectDialog({ project })}
            onDelete={(project) => void removeProject(project)}
          />
        )}
        <section
          className="takeoff-main"
          aria-labelledby={activeProject ? "active-project-heading" : "projects-heading"}
        >
          {!activeProject ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Aún no tienes proyectos"
              description="Crea un proyecto para organizar sus partidas, cálculos y visitas."
              action={
                <div className="project-empty-actions">
                  <Button variant="primary" onClick={openNewProject}>
                    <Plus size={16} aria-hidden="true" /> Crear proyecto
                  </Button>
                  {projects.length === 0 && <SampleProjectButton />}
                </div>
              }
            />
          ) : (
            <>
              <div className="project-header-card project-title-block">
                <div className="title-block-main">
                  <div className="eyebrow">
                    {projectTypologyLabel(activeProject.typology) || "Proyecto"} ·{" "}
                    {projectStatusLabel(activeProject.status)}
                  </div>
                  <h1 id="active-project-heading">{activeProject.name}</h1>
                  <div className="header-buttons">
                    <Button
                      size="sm"
                      disabled={duplicating}
                      onClick={() => void duplicateProject()}
                    >
                      Duplicar
                    </Button>
                    <Button
                      size="sm"
                      className="project-mobile-delete"
                      aria-label={"Eliminar " + activeProject.name}
                      onClick={() => void removeProject(activeProject)}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Eliminar
                    </Button>
                  </div>
                </div>
                <dl className="title-block-grid">
                  <div>
                    <dt>Cliente</dt>
                    <dd>{activeProject.client || "Sin cliente"}</dd>
                  </div>
                  <div>
                    <dt>Ubicación</dt>
                    <dd>{activeProject.location || "Sin ubicación"}</dd>
                  </div>
                  <div className="title-block-total">
                    <dt>Total referencial</dt>
                    <dd className="mono">
                      {formatPen(budget ? budgetResult.totals.total : totals.grandTotal)}
                    </dd>
                  </div>
                </dl>
                <div className="title-block-actions">
                  <Button
                    size="sm"
                    disabled={!takeoffs.length}
                    title={!takeoffs.length ? "Agrega partidas para exportar" : undefined}
                    aria-describedby={!takeoffs.length ? "project-export-hint" : undefined}
                    onClick={exportCsv}
                  >
                    <Download size={14} /> CSV
                  </Button>
                  <Button
                    size="sm"
                    disabled={!takeoffs.length}
                    title={!takeoffs.length ? "Agrega partidas para exportar" : undefined}
                    aria-describedby={!takeoffs.length ? "project-export-hint" : undefined}
                    onClick={() => void exportPdf()}
                  >
                    <FileText size={14} /> PDF
                  </Button>
                  <Button
                    size="sm"
                    disabled={!takeoffs.length || exportingExcel}
                    title={!takeoffs.length ? "Agrega partidas para exportar" : undefined}
                    aria-describedby={!takeoffs.length ? "project-export-hint" : undefined}
                    onClick={() => void exportExcel()}
                  >
                    <Download size={14} aria-hidden="true" />{" "}
                    {exportingExcel ? "Exportando…" : "Presupuesto Excel"}
                  </Button>
                  <Button
                    size="sm"
                    disabled={!takeoffs.length || exportingMetrado}
                    title={!takeoffs.length ? "Agrega partidas para exportar" : undefined}
                    aria-describedby={!takeoffs.length ? "project-export-hint" : undefined}
                    onClick={() => void exportMetrado()}
                  >
                    <FileXls size={14} aria-hidden="true" />
                    {exportingMetrado ? "Exportando…" : "Exportar Excel"}
                  </Button>
                  {!takeoffs.length && (
                    <small className="muted" id="project-export-hint">
                      Agrega partidas para exportar
                    </small>
                  )}
                </div>
              </div>
              <nav
                ref={tabs}
                className="segmented project-tabs"
                aria-label="Secciones del proyecto"
              >
                {projectTabs.map(([id, label, shortLabel]) => (
                  <Link
                    key={id}
                    href={projectHref(activeId, id)}
                    aria-label={label}
                    aria-current={tab === id ? "page" : undefined}
                    scroll={false}
                  >
                    {tab === id && <Check size={14} aria-hidden="true" />}
                    <span className="project-tab-label">{label}</span>
                    <span className="project-tab-short-label">{shortLabel}</span>
                  </Link>
                ))}
              </nav>
              {tab === "resumen" && (
                <ProjectOverview
                  key={activeId}
                  project={activeProject}
                  takeoffs={takeoffs}
                  budget={budget ? budgetResult : null}
                  takeoffsHref={projectHref(activeId, "metrados")}
                  expedienteHref={projectHref(activeId, "expediente")}
                  onEdit={() => setProjectDialog({ project: activeProject })}
                />
              )}
              {tab === "metrados" && (
                <Fragment key={activeId}>
                  <QuickRoomGenerator projectId={activeId} />
                  <TakeoffExtras projectId={activeId} />
                  <TakeoffTable
                    takeoffs={takeoffs}
                    materials={catalog}
                    draft={draft}
                    setDraft={setDraft}
                    onCancelEdit={() => setEditor(undefined)}
                    onSave={saveDraft}
                    onEdit={editTakeoff}
                    onDelete={(takeoff) => void removeTakeoff(takeoff)}
                  />
                  <ProjectBudgetSection
                    projectId={activeId}
                    budget={budget}
                    result={budgetResult}
                  />
                  <Card className="project-budget">
                    <h3>Capítulos y compras</h3>
                    {takeoffs.length === 0 ? (
                      <p className="muted">Agrega partidas para ver capítulos y compras.</p>
                    ) : (
                      <>
                        <h4>Capítulos</h4>
                        {[...new Set(takeoffs.map((row) => chapterFor(row.partName)))].map(
                          (chapter) => (
                            <p key={chapter}>
                              {chapter} · S/{" "}
                              {takeoffs
                                .filter((row) => chapterFor(row.partName) === chapter)
                                .reduce((sum, row) => sum + row.subtotalPen, 0)
                                .toFixed(2)}
                            </p>
                          ),
                        )}
                        <h4>Lista de compras</h4>
                        {shoppingList(takeoffs).map((row) => {
                          const material = catalog.find((item) => item.code === row.code);
                          return (
                            <p key={row.code}>
                              {material?.name ?? row.code} · {row.quantity.toFixed(3)}{" "}
                              {material?.unit} · S/ {row.cost.toFixed(2)}
                              {material && (
                                <small className="mono muted material-code">{row.code}</small>
                              )}
                            </p>
                          );
                        })}
                        <h4>Totales por material</h4>
                        <div className="totals-grid">
                          {Object.entries(totals.byMaterial).map(([code, total]) => {
                            const material = catalog.find((item) => item.code === code);
                            return (
                              <div key={code}>
                                {material?.name ?? code}
                                {material && (
                                  <small className="mono muted material-code">{code}</small>
                                )}
                                <strong>S/ {total.toFixed(2)}</strong>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </Card>
                </Fragment>
              )}
              {tab === "vinculos" && <ProjectHub key={activeId} project={activeProject} />}
              {tab === "expediente" && (
                <div className="project-expediente" key={activeId}>
                  <ProjectChecklist projectId={activeId} />
                  <ProjectDocuments
                    projectId={activeId}
                    documentId={searchParams.get("documento")}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </div>
      {projectDialog && (
        <ProjectDialog
          project={projectDialog.project}
          onClose={() => setProjectDialog(undefined)}
          onSave={saveProjectDetails}
        />
      )}
      {paywall && (
        <PaywallModal onClose={() => setPaywall(false)} title="Función de plan superior">
          <p>
            El plan Gratis incluye un proyecto y PDF con marca de agua. Estudiante y Pro tienen
            proyectos ilimitados y PDF limpio.
          </p>
        </PaywallModal>
      )}
    </div>
  );
}
