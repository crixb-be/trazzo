"use client";

import { useProjects } from "@/lib/offline/hooks";
import { linkQuoteToProject, useQuoteProjectId } from "@/lib/offline/project-hub";

/** Chooses which project a saved quote belongs to. */
export function QuoteProjectLink({
  quoteId,
  defaultId,
  onSelect,
}: {
  quoteId: string | null;
  defaultId: string;
  onSelect: (id: string) => void;
}) {
  const projects = useProjects();
  const linked = useQuoteProjectId(quoteId);
  if (!projects?.length) return null;

  return (
    <label className="quote-project-link">
      <span>Proyecto de esta cotización</span>
      <select
        className="select"
        value={quoteId ? (linked ?? "") : defaultId}
        onChange={(event) => {
          const id = event.target.value;
          if (quoteId) void linkQuoteToProject(quoteId, id || null);
          else onSelect(id);
        }}
      >
        <option value="">Sin proyecto</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    </label>
  );
}
