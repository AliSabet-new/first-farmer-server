import { z } from "zod";

import { PLATFORM_SETTING_KEYS } from "@modules/platform-settings/platform-settings.registry";

export const AdminPlatformSettingKeyParamSchema = z.object({
  key: z.enum(PLATFORM_SETTING_KEYS),
});

export const AdminPlatformSettingUpdateBodySchema = z.record(z.string(), z.unknown());

export const AdminLandingBannerItemIdParamSchema = z.object({
  itemId: z.string().trim().min(1).max(64),
});

export const AdminLandingBannerBodySchema = z.object({
  title: z.string().trim().max(150).optional().nullable(),
  linkUrl: z.string().trim().max(500).optional().nullable(),
  linkTargetType: z
    .enum(["URL", "PROPERTY", "CLASSIFIED", "ARTICLE", "FEED_ITEM"])
    .optional()
    .nullable(),
  linkTargetId: z.coerce.number().int().positive().optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().optional(),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type AdminLandingBannerBodyType = z.infer<typeof AdminLandingBannerBodySchema>;
