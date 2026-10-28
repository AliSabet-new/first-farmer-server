import { z } from "zod";

export const CompareWatchlistAddSchema = z.object({
  trackedItemId: z.coerce.number().int().positive(),
  commodityId: z.coerce.number().int().positive(),
  name: z.string().trim().min(1).max(160),
  unit: z.string().trim().max(40).nullable().optional(),
  notifyEnabled: z.boolean().optional().default(true),
});

export const CompareWatchlistPatchSchema = z.object({
  notifyEnabled: z.boolean(),
});

export const CompareWatchlistTrackedItemParamSchema = z.object({
  trackedItemId: z.coerce.number().int().positive(),
});

export type CompareWatchlistAddSchemaType = z.infer<typeof CompareWatchlistAddSchema>;
export type CompareWatchlistPatchSchemaType = z.infer<typeof CompareWatchlistPatchSchema>;
