import { describe, expect, it } from "vitest";
import type { SiteLogDraft } from "@/lib/offline/site-logs";
import { isSiteLogDraftEmpty } from "./site-log";

const draft: SiteLogDraft = {
  projectId: null,
  visitType: "visita",
  visitDate: "2026-12-03",
  attendees: "",
  workStatus: "",
  findings: "",
  orders: "",
  followUp: "",
  topics: [],
  photos: [],
};

describe("isSiteLogDraftEmpty", () => {
  it("ignores the visit date, type and whitespace", () => {
    expect(isSiteLogDraftEmpty({ ...draft, attendees: " ", findings: "\t\n" })).toBe(true);
  });

  it.each(["attendees", "workStatus", "findings", "orders", "followUp"] as const)(
    "accepts a note in %s",
    (field) => {
      expect(isSiteLogDraftEmpty({ ...draft, [field]: "  Nota  " })).toBe(false);
    },
  );

  it("accepts a project, a topic or a photo independently", () => {
    expect(isSiteLogDraftEmpty({ ...draft, projectId: "project-1" })).toBe(false);
    expect(isSiteLogDraftEmpty({ ...draft, topics: ["seguridad"] })).toBe(false);
    expect(
      isSiteLogDraftEmpty({
        ...draft,
        photos: [
          {
            id: "photo-1",
            dataUrl: "data:image/png;base64,AA==",
            caption: "",
            createdAt: draft.visitDate,
          },
        ],
      }),
    ).toBe(false);
  });
});
