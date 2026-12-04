import { z } from "zod";

export const clientFieldsSchema = z.object({
  name: z.string().trim().min(1),
  document: z.string().trim(),
  email: z.string().trim(),
  phone: z.string().trim(),
  address: z.string().trim(),
  notes: z.string().trim(),
});

export const clientSchema = clientFieldsSchema.extend({
  id: z.string().uuid(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  syncState: z.enum(["local", "pending", "synced"]),
});

export type ClientFields = z.infer<typeof clientFieldsSchema>;
