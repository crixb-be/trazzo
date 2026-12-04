import { describe, expect, it } from "vitest";
import type { Project } from "@/lib/offline/db";
import { ACTIVE_PROJECT_KEY, findActiveProject, getActiveProjectId } from "./active-project";

describe("active project", () => {
  it("reads the saved id and handles missing or unavailable storage", () => {
    expect(
      getActiveProjectId({ getItem: (key) => (key === ACTIVE_PROJECT_KEY ? "p1" : null) }),
    ).toBe("p1");
    expect(getActiveProjectId({ getItem: () => null })).toBeNull();
    expect(
      getActiveProjectId({
        getItem: () => {
          throw new Error("Blocked");
        },
      }),
    ).toBeNull();
  });

  it("returns the current project only when it still exists", () => {
    const project: Project = {
      id: "p1",
      name: "Obra",
      location: "",
      typology: "",
      client: "",
      builtArea: null,
      status: "activo",
      updatedAt: "",
      syncState: "pending",
    };
    expect(findActiveProject([project], "p1")).toBe(project);
    expect(findActiveProject([project], null)).toBeNull();
    expect(findActiveProject([], "p1")).toBeNull();
    expect(findActiveProject(undefined, "p1")).toBeNull();
  });
});
