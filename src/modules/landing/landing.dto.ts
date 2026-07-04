import { z } from "zod";

export const LandingQuerySchema = z.object({
  classifiedLimit: z.coerce.number().int().min(1).max(20).default(8),
  ownerProductLimit: z.coerce.number().int().min(1).max(20).default(8),
  articleLimit: z.coerce.number().int().min(1).max(20).default(8),
  eventLimit: z.coerce.number().int().min(1).max(20).default(4),
  specialSaleLimit: z.coerce.number().int().min(1).max(24).default(12),
  hubLimit: z.coerce.number().int().min(1).max(10).default(3),
  itemsPerHub: z.coerce.number().int().min(1).max(20).default(8),
});

export type LandingQuerySchemaType = z.infer<typeof LandingQuerySchema>;
