import { z } from "zod";
import { organizationTrial } from "@/domain/billing/billing";
export const newWorkspaceInput = z
  .object({
    name: z.string().trim().min(1).max(120),
    slug: z.string().trim().max(100).optional(),
    timezone: z
      .string()
      .default("UTC")
      .refine((value) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }, "Invalid timezone"),
    plan: z.enum(["starter", "growth", "scale"]).default("starter"),
    capacity: z.number().int().optional(),
  })
  .strict()
  .transform((value) => ({
    ...value,
    slug: (value.slug || value.name)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, ""),
    trial: organizationTrial(value.plan, value.capacity),
  }));
export type NewWorkspaceInput = z.output<typeof newWorkspaceInput>;
