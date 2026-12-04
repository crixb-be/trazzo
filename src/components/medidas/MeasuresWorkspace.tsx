"use client";

import { FolderPlus, Search, Star } from "@/components/ui/icons";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/ui/Chip";
import { Modal } from "@/components/ui/Modal";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import { SectorFilters } from "@/components/normativa/SectorFilters";
import { matchesSector, SECTORS } from "@/lib/normativa/sectors";
import { MEASURES } from "@/data/medidas";
import { PocketDiagram } from "@/components/svg-diagrams/PocketDiagram";
import { SaveToProject } from "@/components/ui/SaveToProject";
import { ShareResult } from "@/components/ui/ShareResult";
import { measureResultSheet } from "@/lib/share/workspace-sheets";
import { toggleFavorite, useLibraryActivity } from "@/lib/offline/library";
import { matchesAccessFilter, measureFavoriteKey, parseAccessFilter } from "@/lib/ui/access-filter";
import { normalize } from "@/lib/search/normalize";

const measureCodes = new Set(MEASURES.map(({ norm_code }) => norm_code));
const categories = [...new Set(MEASURES.map(({ category }) => category))];
const measureSectors = [
  ...SECTORS.filter(
    ({ id, codes }) => id === "todos" || codes.some((code) => measureCodes.has(code)),
  ),
  { id: "referencias", label: "Referencias de diseño" } as const,
];

export function MeasuresWorkspace() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const query = searchParams.get("q") ?? "";
  const category = searchParams.get("cat");
  const sector = measureSectors.find(({ id }) => id === searchParams.get("sector"))?.id ?? "todos";
  const normCode = searchParams.get("norm");
  const access = parseAccessFilter(searchParams);
  const [saving, setSaving] = useState<(typeof MEASURES)[number] | null>(null);
  const activity = useLibraryActivity();
  const favorites = new Set(activity.filter((a) => a.favorite).map((a) => a.slug));

  function syncUrl(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [name, value] of Object.entries(changes)) {
      if (value !== null) params.set(name, value);
      else params.delete(name);
    }
    window.history.replaceState(
      null,
      "",
      params.size ? pathname + "?" + params.toString() : pathname,
    );
  }

  const matches = MEASURES.filter(
    (m) =>
      (!category || category === "Todas" || category === m.category) &&
      (sector === "todos" ||
        (sector === "referencias"
          ? !m.norm_code
          : Boolean(m.norm_code && matchesSector(sector, m.norm_code)))) &&
      (!normCode || normCode === "Todos" || normCode === m.norm_code) &&
      matchesAccessFilter(access, {
        isPro: false,
        favorite: favorites.has(measureFavoriteKey(m.id)),
      }) &&
      normalize([m.title, m.note, m.norm_code, m.article].join(" ")).includes(normalize(query)),
  );

  return (
    <div className="measures-page">
      <header className="page-intro">
        <div className="eyebrow">Referencias / Anteproyecto</div>
        <h1 className="page-title">Medidas de bolsillo</h1>
        <p className="lead">
          Referencias de diseño y medidas normativas para anteproyecto. Cada ficha indica su estado
          de verificación.
        </p>
      </header>
      <div className="catalog-toolbar measures-toolbar">
        <div className="search-box catalog-search">
          <Search size={17} aria-hidden="true" />
          <input
            className="input"
            aria-label="Buscar medidas"
            value={query}
            placeholder="Persona, baño, clóset…"
            onChange={(event) => syncUrl({ q: event.target.value })}
          />
        </div>
      </div>
      <SectorFilters
        options={measureSectors}
        sector={sector}
        onSectorChange={(next) => syncUrl({ sector: next === "todos" ? null : next, norm: null })}
        favorites={access === "favoritas"}
        onToggleFavorites={() =>
          syncUrl({ acceso: access === "favoritas" ? null : "favoritas", free: null })
        }
        count={matches.length === 1 ? "1 medida" : matches.length + " medidas"}
      >
        <span className="sector-filter-divider" aria-hidden="true" />
        {categories.map((name) => (
          <Chip
            key={name}
            active={category === name}
            aria-pressed={category === name}
            onClick={() => syncUrl({ cat: category === name ? null : name })}
          >
            {name}
          </Chip>
        ))}
      </SectorFilters>
      <div className="measure-grid">
        {matches.map((m) => {
          const favorite = favorites.has(measureFavoriteKey(m.id));
          return (
            <article className="card measure-card" key={m.id}>
              <div className="measure-diagram">
                <PocketDiagram measure={m} />
              </div>
              <h2>{m.title}</h2>
              <p className="measure-note">{m.note}</p>
              <div className="measure-card-head">
                <VerificationBadge source={m} hideVerified />
                <div className="measure-actions">
                  <button
                    type="button"
                    className="icon-btn measure-favorite"
                    aria-pressed={favorite}
                    aria-label={
                      (favorite ? "Quitar de favoritas: " : "Agregar a favoritas: ") + m.title
                    }
                    onClick={() => void toggleFavorite(measureFavoriteKey(m.id))}
                  >
                    <Star size={16} weight={favorite ? "fill" : "regular"} aria-hidden="true" />
                  </button>
                  <ShareResult
                    sheet={measureResultSheet(m)}
                    diagramScope=".measure-card"
                    actionLabel={"Acciones de " + m.title}
                    extraItems={[
                      {
                        label: "Guardar en proyecto",
                        icon: <FolderPlus size={14} aria-hidden="true" />,
                        onSelect: () => setSaving(m),
                      },
                    ]}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!matches.length && (
        <p className="panel-empty muted">
          {access === "favoritas"
            ? "No hay medidas favoritas con estos filtros."
            : "No hay medidas con ese filtro."}{" "}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              syncUrl({ q: null, cat: null, sector: null, norm: null, acceso: null, free: null })
            }
          >
            Limpiar filtros
          </button>
        </p>
      )}
      {saving && (
        <Modal title="Guardar en proyecto" onClose={() => setSaving(null)}>
          <SaveToProject sheet={measureResultSheet(saving)} onClose={() => setSaving(null)} />
        </Modal>
      )}
    </div>
  );
}
