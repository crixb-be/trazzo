import type { BudgetResult } from "@/lib/calculators/budget";
import { chapterFor } from "@/lib/calculators/takeoff";
import type { Project, Takeoff } from "@/lib/offline/db";

export function projectIndicators({
  builtArea,
  takeoffs,
  budget,
}: {
  builtArea: Project["builtArea"];
  budget?: BudgetResult | null;
  takeoffs: readonly Pick<Takeoff, "partName" | "subtotalPen">[];
}) {
  const area = builtArea !== null && Number.isFinite(builtArea) && builtArea > 0 ? builtArea : null;
  const total = takeoffs.length
    ? (budget?.totals.total ?? takeoffs.reduce((sum, row) => sum + row.subtotalPen, 0))
    : null;
  return {
    area,
    total,
    costPerSquareMeter: area !== null && total !== null ? total / area : null,
    count: budget?.lines.length ?? takeoffs.length,
    chapters: [
      ...new Set(
        budget?.lines.map((line) => line.chapter) ??
          takeoffs.map((row) => chapterFor(row.partName)),
      ),
    ],
  };
}
