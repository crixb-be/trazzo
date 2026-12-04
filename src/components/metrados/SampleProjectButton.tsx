"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, toast } from "@/components/ui";
import { Sparkles } from "@/components/ui/icons";
import { createSampleProject } from "@/lib/offline/sample-project";
import { useCurrentPlan } from "@/lib/plans/use-current-plan";

export function SampleProjectButton() {
  const router = useRouter();
  const { plan } = useCurrentPlan();
  const [creating, setCreating] = useState(false);

  async function explore() {
    if (creating) return;
    setCreating(true);
    try {
      const project = await createSampleProject(plan);
      if (!project) {
        toast("Alcanzaste el límite de proyectos de tu plan.", "error");
        return;
      }
      const href = "/metrados?project=" + project.id;
      if (window.location.pathname === "/metrados") window.history.pushState(null, "", href);
      else if (!navigator.onLine) window.location.assign(href);
      else router.push(href);
    } catch {
      toast("No se pudo crear el proyecto de ejemplo. Inténtalo de nuevo.", "error");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Button
      type="button"
      className="sample-project-button"
      disabled={creating}
      aria-busy={creating}
      onClick={() => void explore()}
    >
      <Sparkles size={16} aria-hidden="true" />
      {creating ? "Creando proyecto de ejemplo…" : "Explorar con un proyecto de ejemplo"}
    </Button>
  );
}
