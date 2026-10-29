import { z } from "zod";

export const CompareQueryWatchlistLaneSchema = z.enum([
  "products",
  "ads",
  "inputsSuppliers",
  "equipmentSuppliers",
  "productSuppliers",
]);

export const CompareQueryWatchlistAddSchema = z.object({
  query: z.string().trim().min(1).max(100),
  lane: CompareQueryWatchlistLaneSchema.default("products"),
  notifyEnabled: z.boolean().optional(),
});

export const CompareQueryWatchlistPatchSchema = z.object({
  notifyEnabled: z.boolean(),
});

export const CompareQueryWatchlistIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CompareQueryWatchlistAddSchemaType = z.infer<typeof CompareQueryWatchlistAddSchema>;
export type CompareQueryWatchlistPatchSchemaType = z.infer<typeof CompareQueryWatchlistPatchSchema>;
