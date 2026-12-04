"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, Compass, FolderOpen, Sparkles, Plus } from "@/components/ui/icons";
import { ProjectStageStepper } from "@/components/metrados/ProjectStageStepper";
import { disciplineVisual, HOME_SHORTCUTS } from "./tool-visuals";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { GlobalSearch, Badge } from "@/components/ui";
import { RNE_CARDS, type RneCategory } from "@/data/seed-rne";
import { db } from "@/lib/offline/db";
import { LoadingState } from "@/components/ui/LoadingState";
import { useCards, useProjects } from "@/lib/offline/hooks";
import { useLibraryActivity } from "@/lib/offline/library";
import { projectTypologyLabel } from "@/lib/projects/labels";
const categories: Array<{ name: RneCategory; label: string }> = [
  { name: "Accesibilidad", label: "Accesibi\u00ADlidad" },
  { name: "Circulación", label: "Circulación" },
  { name: "Seguridad", label: "Seguridad" },
  { name: "Sanitarias", label: "Sanitarias" },
  { name: "Estacionamientos", label: "Estaciona\u00ADmientos" },
  { name: "Salud", label: "Salud" },
  { name: "Educación", label: "Educación" },
  { name: "Servicios Comunales", label: "Servicios Comunales" },
];

/** Frequent field searches; each chip fills the search box. */
const QUICK_SEARCHES = ["garganta", "alféizar", "cochera", "A.120"];

function plural(count: number, one: string, many: string): string {
  return count + " " + (count === 1 ? one : many);
}

export function HomeDashboard() {
  const cards = useCards();
  const projects = useProjects();
  const [quickQuery, setQuickQuery] = useState("");

  const library = cards.length ? cards : RNE_CARDS;
  const categoryCounts = new Map<RneCategory, number>();
  for (const category of categories) categoryCounts.set(category.name, 0);
  for (const card of library)
    categoryCounts.set(card.category, (categoryCounts.get(card.category) ?? 0) + 1);

  const activity = useLibraryActivity();
  const recentCards = activity
    .filter((a) => a.visitedAt)
    .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
    .map((a) => library.find((c) => c.slug === a.slug))
    .filter((c): c is (typeof RNE_CARDS)[number] => !!c)
    .slice(0, 4);
  const allActive = useMemo(
    () => projects?.filter((project) => project.status === "activo") ?? [],
    [projects],
  );
  const activeProjects = useMemo(() => allActive.slice(0, 3), [allActive]);
  const takeoffStats = useLiveQuery(async () => {
    const ids = activeProjects.map(({ id }) => id);
    const totals = new Map<string, number>();
    const counts = new Map<string, number>();
    if (!db || !ids.length) return { totals, counts };
    const takeoffs = await db.takeoffs.where("projectId").anyOf(ids).toArray();
    for (const { projectId, subtotalPen } of takeoffs) {
      totals.set(projectId, (totals.get(projectId) ?? 0) + subtotalPen);
      counts.set(projectId, (counts.get(projectId) ?? 0) + 1);
    }
    return { totals, counts };
  }, [activeProjects]);
  const [focusProject, ...otherProjects] = activeProjects;
  const nothingYet =
    projects !== undefined && activeProjects.length === 0 && recentCards.length === 0;

  return (
    <div className="home-dashboard home-layout">
      <section className="home-command" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="home-command-kicker">Del estudio a la obra</p>
          <h1 className="page-title" id="home-title">
            Herramientas de obra
          </h1>
          <p className="lead">Normativa RNE, cálculos y metrados a mano, con o sin señal.</p>
        </div>
        <div className="hero-search">
          <GlobalSearch
            key={quickQuery}
            variant="inline"
            initialQuery={quickQuery}
            autoFocus={Boolean(quickQuery)}
          />
          <div className="quick-chips" role="group" aria-label="Búsquedas rápidas">
            {QUICK_SEARCHES.map((term) => (
              <button
                type="button"
                className="quick-chip"
                key={term}
                aria-pressed={quickQuery === term}
                onClick={() => setQuickQuery(term)}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      </section>

      <nav className="home-bento" aria-label="Accesos directos">
        {HOME_SHORTCUTS.map(({ href, title, detail, icon: Icon, family }) => (
          <Link className="bento-tile" href={href} key={href} data-family={family}>
            <span className="bento-icon" aria-hidden="true">
              <Icon size={22} weight="duotone" />
            </span>
            <span className="bento-copy">
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
            <ArrowUpRight className="bento-arrow" size={16} aria-hidden="true" />
          </Link>
        ))}
      </nav>

      {nothingYet ? (
        <section className="dashboard-section home-start-strip" aria-labelledby="home-start-title">
          <span className="home-start-icon" aria-hidden="true">
            <Compass size={20} />
          </span>
          <div className="home-start-copy">
            <h2 id="home-start-title">Empieza por un proyecto o una ficha</h2>
            <p className="muted">
              Tus proyectos activos y las fichas que abras aparecerán aquí para retomarlos rápido.
            </p>
          </div>
          <div className="home-start-actions">
            <Link className="btn btn-primary" href="/metrados">
              <Plus size={15} aria-hidden="true" /> Nuevo proyecto
            </Link>
            <Link className="btn" href="/normativa">
              <BookOpen size={15} aria-hidden="true" /> Explorar normativa
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className="dashboard-section dashboard-panel home-focus">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Proyecto en curso</div>
                {focusProject ? (
                  <h2>
                    <Link href={`/metrados?project=${focusProject.id}`}>{focusProject.name}</Link>
                  </h2>
                ) : (
                  <h2>Tu trabajo local</h2>
                )}
                {focusProject && (
                  <small className="muted">
                    {focusProject.location || "Sin ubicación"} ·{" "}
                    {projectTypologyLabel(focusProject.typology) || "Sin tipología"}
                  </small>
                )}
              </div>
              {focusProject ? (
                <span className="home-focus-total mono">
                  {takeoffStats
                    ? "S/ " + (takeoffStats.totals.get(focusProject.id) ?? 0).toFixed(2)
                    : "…"}
                </span>
              ) : (
                <Link className="icon-btn" href="/metrados" aria-label="Abrir proyectos de obra">
                  <ArrowUpRight size={17} />
                </Link>
              )}
            </div>
            {projects === undefined ? (
              <LoadingState label="Cargando proyectos…" />
            ) : !focusProject ? (
              <div className="panel-empty panel-empty-action">
                <span className="muted small">
                  Aún no hay proyectos. Se guardan primero en este dispositivo.
                </span>
                <Link className="btn btn-sm" href="/metrados">
                  <Plus size={14} aria-hidden="true" /> Nuevo proyecto
                </Link>
              </div>
            ) : (
              <>
                <ProjectStageStepper
                  compact
                  projectId={focusProject.id}
                  takeoffsCount={takeoffStats?.counts.get(focusProject.id) ?? 0}
                />
                <div className="home-focus-others">
                  {otherProjects.map((project) => (
                    <Link
                      href={`/metrados?project=${project.id}`}
                      key={project.id}
                      className="project-chip"
                    >
                      <FolderOpen size={15} aria-hidden="true" />
                      <span>{project.name}</span>
                    </Link>
                  ))}
                  <Link className="source-link" href="/metrados">
                    {allActive.length > 1
                      ? "Ver los " + allActive.length + " proyectos"
                      : "Ver proyectos"}
                  </Link>
                </div>
              </>
            )}
          </section>

          {recentCards.length > 0 && (
            <section className="dashboard-section home-recent">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Fichas recientes</div>
                  <h2>Para revisar hoy</h2>
                </div>
                <Link className="source-link" href="/normativa">
                  Ver normativa
                </Link>
              </div>
              <ul className="recent-rail" role="list">
                {recentCards.map((card) => (
                  <li key={card.slug}>
                    <Link href={"/normativa/" + card.slug} className="recent-card">
                      <span className="recent-card-top">
                        <span className="mono norm-code">{card.norm_code}</span>
                        {card.is_pro && <Badge variant="pro">PRO</Badge>}
                      </span>
                      <strong>{card.title}</strong>
                      <small>{card.article}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <section className="surface-card home-assistant" aria-labelledby="home-assistant-title">
        <div className="home-assistant-heading">
          <span className="tile-icon">
            <Sparkles size={22} weight="duotone" aria-hidden="true" />
          </span>
          <div>
            <h2 id="home-assistant-title">Pregunta al Asistente RNE</h2>
            <p className="muted">
              Respuestas con citas del RNE, también sin señal con las fichas locales.
            </p>
          </div>
          <Link href="/asistente" className="btn btn-primary">
            Abrir chat
          </Link>
        </div>
        <div className="quick-chips" aria-label="Preguntas de ejemplo">
          {[
            "¿Cuál es el ancho mínimo de una rampa?",
            "¿Cuántos contrapasos admite un tramo?",
            "¿Cómo se calcula la dotación de agua?",
          ].map((question) => (
            <Link
              className="quick-chip"
              key={question}
              href={"/asistente?q=" + encodeURIComponent(question)}
            >
              {question}
            </Link>
          ))}
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">Biblioteca local</div>
            <h2>Normas por disciplina</h2>
          </div>
          <Link className="source-link" href="/normativa">
            Ver normativa
          </Link>
        </div>
        <div className="category-grid">
          {categories.map((category) => {
            const count = categoryCounts.get(category.name) ?? 0;
            const { icon: Icon, family } = disciplineVisual(category.name);
            return (
              <Link
                className="discipline-card"
                href={
                  category.name === "Educación"
                    ? "/normativa?sector=educacion"
                    : "/normativa?cat=" + encodeURIComponent(category.name)
                }
                key={category.name}
                data-family={family}
              >
                <span className="discipline-icon" aria-hidden="true">
                  <Icon size={18} weight="duotone" />
                </span>
                <span className="discipline-copy">
                  <span className="discipline-name">{category.label}</span>
                  <span className="count-pill">{plural(count, "ficha", "fichas")}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
