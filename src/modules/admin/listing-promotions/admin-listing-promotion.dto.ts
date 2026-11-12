import { z } from "zod";

import { PaginationQuerySchema } from "@/common";
import {
  LISTING_PROMOTION_RECORD_SOURCES,
  LISTING_PROMOTION_TYPES,
  PROMOTABLE_ENTITY_TYPES,
} from "@/config/schema/enums";

export const AdminListingPromotionRecordsQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  source: z.enum(LISTING_PROMOTION_RECORD_SOURCES).optional(),
  promotionType: z.enum(LISTING_PROMOTION_TYPES).optional(),
  entityType: z.enum(PROMOTABLE_ENTITY_TYPES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export type AdminListingPromotionRecordsQueryType = z.infer<
  typeof AdminListingPromotionRecordsQuerySchema
>;
