import { z } from "zod";
import type { ProjectChecklist } from "@/lib/offline/db";

const timestamp = z.string().datetime({ offset: true });

export const projectChecklistSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  checked: z.record(z.object({ at: timestamp })),
  notes: z.record(z.string()).optional(),
  updatedAt: timestamp,
  syncState: z.enum(["local", "pending", "synced"]),
}) satisfies z.ZodType<ProjectChecklist>;
