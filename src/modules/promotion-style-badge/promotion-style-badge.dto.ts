import { z } from "zod";

import { PROMOTION_STYLE_BADGE_ICON_KEYS } from "@/config/schema/enums";
import { slugifyPromotionStyleBadge } from "@modules/promotion-style-badge/promotion-style-badge.utils";

const optionalSlugSchema = z.preprocess((value) => {
  if (value == null || value === "") return undefined;
  const normalized = slugifyPromotionStyleBadge(String(value));
  return normalized || undefined;
}, z.string().min(1).max(64).regex(/^[A-Z0-9_]+$/).optional());

const formBoolean = z.preprocess((value) => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0 || value == null || value === "")
    return false;
  return value;
}, z.boolean());

const badgeFields = {
  label: z.string().trim().min(1).max(255),
  slug: optionalSlugSchema,
  iconKey: z.enum(PROMOTION_STYLE_BADGE_ICON_KEYS),
  className: z.string().trim().min(1).max(255),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: formBoolean.optional(),
};

export const PromotionStyleBadgeListQuery = z.object({
  activeOnly: formBoolean.optional(),
});

export const AdminPromotionStyleBadgeCreateBody = z.object(badgeFields);
export const AdminPromotionStyleBadgeUpdateBody = z.object(badgeFields).partial();

export type PromotionStyleBadgeListQueryType = z.infer<typeof PromotionStyleBadgeListQuery>;
export type AdminPromotionStyleBadgeCreateBodyType = z.infer<typeof AdminPromotionStyleBadgeCreateBody>;
export type AdminPromotionStyleBadgeUpdateBodyType = z.infer<typeof AdminPromotionStyleBadgeUpdateBody>;
