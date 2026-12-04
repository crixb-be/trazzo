"use client";

import { useSyncExternalStore } from "react";
import type { Project } from "@/lib/offline/db";
import { useProjects } from "@/lib/offline/hooks";

export const ACTIVE_PROJECT_KEY = "trazzo-active-project";
const changeEvent = "trazzo-active-project-change";

export function getActiveProjectId(storage?: Pick<Storage, "getItem">): string | null {
  try {
    return (storage ?? window.localStorage).getItem(ACTIVE_PROJECT_KEY) || null;
  } catch {
    return null;
  }
}

export function setActiveProject(id: string): void {
  try {
    if (getActiveProjectId() === id) return;
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, id);
    window.dispatchEvent(new Event(changeEvent));
  } catch {
    // The selected project still works when storage is unavailable.
  }
}

export function clearActiveProject(): void {
  try {
    window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
    window.dispatchEvent(new Event(changeEvent));
  } catch {
    // Storage can be unavailable in restricted browsing contexts.
  }
}

export function findActiveProject(
  projects: readonly Project[] | undefined,
  id: string | null,
): Project | null {
  return projects?.find((project) => project.id === id) ?? null;
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === ACTIVE_PROJECT_KEY || event.key === null) onChange();
  }

  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useActiveProject(): Project | null {
  const projects = useProjects();
  const id = useSyncExternalStore(subscribe, getActiveProjectId, () => null);
  return findActiveProject(projects, id);
}
