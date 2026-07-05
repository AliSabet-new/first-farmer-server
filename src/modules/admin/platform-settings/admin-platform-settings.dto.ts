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

export const AdminLandingPromoBannerBodySchema = z.object({
  badgeLabel: z.string().trim().max(100).optional(),
  content: z.string().trim().max(1000).optional(),
  highlightText: z.string().trim().max(100).optional().nullable(),
  linkUrl: z.string().trim().max(500).optional().nullable(),
  ctaLabel: z.string().trim().max(100).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().optional(),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type AdminLandingPromoBannerBodyType = z.infer<typeof AdminLandingPromoBannerBodySchema>;

export const AdminLandingMapPromoBodySchema = z.object({
  isActive: z.coerce.boolean().optional(),
  imagePath: z.string().trim().min(1).max(512).optional().nullable(),
  linkUrl: z.string().trim().max(500).optional(),
  ctaLabel: z.string().trim().max(150).optional(),
  badgeLabel: z.string().trim().max(100).optional().nullable(),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type AdminLandingMapPromoBodyType = z.infer<typeof AdminLandingMapPromoBodySchema>;

export const AdminLandingAboutBodySchema = z.object({
  isActive: z.coerce.boolean().optional(),
  outerImagePath: z.string().trim().min(1).max(512).optional().nullable(),
  title: z.string().trim().max(100).optional(),
  subtitle: z.string().trim().max(200).optional(),
  body: z.string().trim().max(2000).optional(),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type AdminLandingAboutBodyType = z.infer<typeof AdminLandingAboutBodySchema>;

export const AdminSearchSuggestionItemIdParamSchema = z.object({
  itemId: z.string().trim().min(1).max(64),
});

export const AdminSearchSuggestionBodySchema = z.object({
  term: z.string().trim().min(1).max(100),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().optional(),
});

export const AdminSearchSuggestionUpdateBodySchema = z.object({
  term: z.string().trim().min(1).max(100).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().optional(),
});

export type AdminSearchSuggestionBodyType = z.infer<typeof AdminSearchSuggestionBodySchema>;
export type AdminSearchSuggestionUpdateBodyType = z.infer<typeof AdminSearchSuggestionUpdateBodySchema>;

export const AdminSearchSuggestionSettingsBodySchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  maxDisplay: z.coerce.number().int().min(1).max(20).optional(),
  trendingDays: z.coerce.number().int().min(1).max(90).optional(),
  includeTrending: z.coerce.boolean().optional(),
  blockedTerms: z.array(z.string().trim().min(1).max(100)).optional(),
});

export type AdminSearchSuggestionSettingsBodyType = z.infer<typeof AdminSearchSuggestionSettingsBodySchema>;

export const AdminSearchSuggestionBlockTermBodySchema = z.object({
  term: z.string().trim().min(1).max(100),
});

export type AdminSearchSuggestionBlockTermBodyType = z.infer<typeof AdminSearchSuggestionBlockTermBodySchema>;
