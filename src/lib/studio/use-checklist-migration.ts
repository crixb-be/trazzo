"use client";

import { useEffect } from "react";
import { toast } from "@/components/ui/Feedback";
import { migrateLegacyChecklist } from "@/lib/offline/checklists";
import { getActiveDatabase } from "@/lib/offline/workspace";
import { EXPEDIENTE_CHECKLIST_KEY, workspaceStorageKey } from "@/lib/offline/workspace-storage";
import { getActiveProjectId } from "@/lib/projects/active-project";

export function useLegacyChecklistMigration(projectCount: number | undefined) {
  useEffect(() => {
    if (projectCount === undefined) return;
    let storage: Storage;
    try {
      storage = window.localStorage;
      if (storage.getItem(workspaceStorageKey(EXPEDIENTE_CHECKLIST_KEY)) === null) return;
    } catch {
      return;
    }
    void migrateLegacyChecklist(
      getActiveDatabase(),
      storage,
      workspaceStorageKey(EXPEDIENTE_CHECKLIST_KEY),
      getActiveProjectId(),
    ).catch(() => toast("No se pudieron trasladar las marcas del checklist anterior.", "error"));
  }, [projectCount]);
}
