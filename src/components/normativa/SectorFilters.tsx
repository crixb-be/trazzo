"use client";

import { Star } from "@/components/ui/icons";
import { useEffect, useRef, type ReactNode } from "react";
import { Chip } from "@/components/ui/Chip";

export function SectorFilters<Id extends string>({
  options,
  sector,
  onSectorChange,
  favorites,
  onToggleFavorites,
  count,
  children,
}: {
  options: readonly { id: Id; label: string }[];
  sector: Id;
  onSectorChange: (id: Id) => void;
  favorites: boolean;
  onToggleFavorites: () => void;
  count: string;
  children?: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sector === "todos") return;
    const container = row.current;
    const active = container?.querySelector<HTMLElement>('[data-sector][aria-pressed="true"]');
    if (!container || !active) return;
    const box = container.getBoundingClientRect();
    const pill = active.getBoundingClientRect();
    if (pill.left < box.left || pill.right > box.right)
      container.scrollLeft += pill.left - box.left - (box.width - pill.width) / 2;
  }, [sector]);

  return (
    <div className="sector-filters">
      <div
        className="filter-row sector-filter-row"
        role="group"
        aria-label="Filtros de catálogo"
        ref={row}
      >
        <Chip active={favorites} aria-pressed={favorites} onClick={onToggleFavorites}>
          <Star size={14} weight={favorites ? "fill" : "regular"} aria-hidden="true" />
          Favoritas
        </Chip>
        {options.map(({ id, label }) => {
          // With Favoritas on and no sector picked, "Todos" is not the active filter.
          const isAll = id === "todos";
          const active = sector === id && !(isAll && favorites);
          return (
            <Chip
              key={id}
              data-sector={id}
              active={active}
              aria-pressed={active}
              onClick={() => {
                // "Todos" while only Favoritas is on means "show everything again".
                if (isAll && favorites && sector === id) onToggleFavorites();
                else onSectorChange(id);
              }}
            >
              {label}
            </Chip>
          );
        })}
        {children}
      </div>
      <span className="catalog-count mono" role="status">
        {count}
      </span>
    </div>
  );
}
