import { z } from "zod";

import {
  MAX_STORY_CAPTION_LENGTH,
  MAX_STORY_CLIP_LINKS,
  PLATFORM_SETTING_KEYS,
  STORY_ATTACHMENT_KINDS,
} from "@modules/platform-settings/platform-settings.registry";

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

const formBoolean = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  return value;
}, z.boolean().optional());

const optionalDate = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (value == null || value === "") return null;
  return value;
}, z.coerce.date().nullable().optional());

const optionalMarkup = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}, z.string().max(50_000).nullable().optional());

const optionalCss = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (value == null) return null;
  const text = String(value);
  return text.trim() ? text : null;
}, z.string().max(120_000).nullable().optional());

export const AdminLandingPopupBodySchema = z.object({
  title: z.string().trim().max(150).optional().nullable(),
  html: optionalMarkup,
  htmlCss: optionalCss,
  linkUrl: z.string().trim().max(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: formBoolean.optional(),
  audience: z.enum(["public", "authenticated"]).optional(),
  startsAt: optionalDate.optional(),
  endsAt: optionalDate.optional(),
  delaySeconds: z.coerce.number().int().min(0).max(300).optional(),
  visibleSeconds: z.coerce.number().int().min(0).max(300).optional(),
  maxShows: z.coerce.number().int().min(1).max(100).optional(),
});

export type AdminLandingPopupBodyType = z.infer<typeof AdminLandingPopupBodySchema>;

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

const AdminLandingStoryClipExtras = {
  caption: z.string().trim().max(MAX_STORY_CAPTION_LENGTH, "توضیح حداکثر ۵۰۰ نویسه است.").optional().nullable(),
  links: z
    .array(
      z.object({
        kind: z.enum(STORY_ATTACHMENT_KINDS),
        id: z.coerce.number().int().positive(),
      }),
    )
    .max(MAX_STORY_CLIP_LINKS, "حداکثر ۶ مورد به هر بخش وصل کنید.")
    .optional(),
};

export const AdminLandingStoryClipSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("video"),
    videoPublicId: z.string().uuid(),
    ...AdminLandingStoryClipExtras,
  }),
  z.object({
    kind: z.literal("image"),
    imageUrl: z.string().trim().min(1).max(1000),
    ...AdminLandingStoryClipExtras,
  }),
]);

export type AdminLandingStoryClipType = z.infer<typeof AdminLandingStoryClipSchema>;

const AdminLandingStoryFieldsSchema = z.object({
  title: z.string().trim().min(1, "عنوان استوری الزامی است.").max(40),
  clips: z.array(AdminLandingStoryClipSchema).max(10).optional(),
  videoPublicIds: z.array(z.string().uuid()).max(10).optional(),
  linkUrl: z.string().trim().max(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().optional(),
});

export const AdminLandingStoryBodySchema = AdminLandingStoryFieldsSchema.superRefine((value, ctx) => {
  const count = value.clips?.length ?? value.videoPublicIds?.length ?? 0;
  if (count < 1) {
    ctx.addIssue({
      code: "custom",
      path: ["clips"],
      message: "حداقل یک ویدیو یا تصویر لازم است.",
    });
  }
});

export type AdminLandingStoryBodyType = z.infer<typeof AdminLandingStoryBodySchema>;

export const AdminLandingStoryUpdateSchema = AdminLandingStoryFieldsSchema.partial();

export const AdminLandingStoryTargetQuerySchema = z.object({
  kind: z.enum(STORY_ATTACHMENT_KINDS),
  q: z.string().trim().max(80).optional(),
});

export type AdminLandingStoryTargetQueryType = z.infer<typeof AdminLandingStoryTargetQuerySchema>;

export type AdminLandingStoryUpdateType = z.infer<typeof AdminLandingStoryUpdateSchema>;
