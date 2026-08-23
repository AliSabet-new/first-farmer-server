import { z } from "zod";

export const LandingQuerySchema = z.object({
  classifiedLimit: z.coerce.number().int().min(1).max(20).default(8),
  ownerProductLimit: z.coerce.number().int().min(1).max(20).default(8),
  articleLimit: z.coerce.number().int().min(1).max(20).default(8),
  eventLimit: z.coerce.number().int().min(1).max(20).default(4),
  specialSaleLimit: z.coerce.number().int().min(1).max(24).default(12),
  hotSearchLimit: z.coerce.number().int().min(1).max(12).default(6),
  hubLimit: z.coerce.number().int().min(1).max(10).default(3),
  itemsPerHub: z.coerce.number().int().min(1).max(20).default(8),
});

export const LandingMapMarkersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(300),
  layers: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      const parts = (value ?? "products,ads")
        .split(",")
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean);
      return {
        products: parts.includes("products") || parts.includes("all"),
        ads: parts.includes("ads") || parts.includes("all"),
      };
    }),
});

export type LandingQuerySchemaType = z.infer<typeof LandingQuerySchema>;
export type LandingMapMarkersQueryType = z.infer<typeof LandingMapMarkersQuerySchema>;
