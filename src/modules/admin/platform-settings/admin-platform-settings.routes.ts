import { Router } from "express";

import { validate } from "@/core";

import { adminPlatformSettingsController } from "@modules/admin/platform-settings/admin-platform-settings.controller";
import {
  adminLandingBannerController,
  adminLandingBannerImageUpload,
} from "@modules/admin/platform-settings/admin-landing-banner.controller";
import {
  adminLandingPopupController,
  adminLandingPopupImageUpload,
} from "@modules/admin/platform-settings/admin-landing-popup.controller";
import {
  adminLandingPromoBannerController,
  adminLandingPromoBannerImageUpload,
} from "@modules/admin/platform-settings/admin-landing-promo-banner.controller";
import {
  adminLandingMapPromoController,
  adminLandingMapPromoImageUpload,
} from "@modules/admin/platform-settings/admin-landing-map-promo.controller";
import {
  adminLandingAboutController,
  adminLandingAboutImageUpload,
} from "@modules/admin/platform-settings/admin-landing-about.controller";
import { adminLandingStoryController } from "@modules/admin/platform-settings/admin-landing-story.controller";
import { adminMediaController, adminMediaImageUpload } from "@modules/admin/platform-settings/admin-media.controller";
import { adminPromotionFeesController } from "@modules/admin/platform-settings/admin-promotion-fees.controller";
import { adminSearchSuggestionController } from "@modules/admin/platform-settings/admin-search-suggestion.controller";
import {
  AdminLandingBannerBodySchema,
  AdminLandingBannerItemIdParamSchema,
  AdminLandingPopupBodySchema,
  AdminLandingAboutBodySchema,
  AdminLandingStoryBodySchema,
  AdminLandingStoryTargetQuerySchema,
  AdminLandingStoryUpdateSchema,
  AdminLandingMapPromoBodySchema,
  AdminLandingPromoBannerBodySchema,
  AdminPlatformSettingKeyParamSchema,
  AdminSearchSuggestionBlockTermBodySchema,
  AdminSearchSuggestionBodySchema,
  AdminSearchSuggestionItemIdParamSchema,
  AdminSearchSuggestionSettingsBodySchema,
  AdminSearchSuggestionUpdateBodySchema,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";
import { PromotionFeesSettingsPartialSchema } from "@modules/platform-settings/platform-settings.registry";
import { validateAdminPlatformSettingUpdate } from "@modules/admin/platform-settings/admin-platform-settings.validate";

const router = Router();

const bannerRouter = Router();

bannerRouter.get("/", adminLandingBannerController.list);
bannerRouter.post(
  "/",
  adminLandingBannerImageUpload,
  validate({ body: AdminLandingBannerBodySchema }),
  adminLandingBannerController.create,
);
bannerRouter.patch(
  "/:itemId",
  adminLandingBannerImageUpload,
  validate({ params: AdminLandingBannerItemIdParamSchema, body: AdminLandingBannerBodySchema }),
  adminLandingBannerController.update,
);
bannerRouter.delete(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema }),
  adminLandingBannerController.remove,
);

router.use("/landing-banners", bannerRouter);

const storyRouter = Router();

storyRouter.get("/", adminLandingStoryController.list);
storyRouter.get(
  "/targets",
  validate({ query: AdminLandingStoryTargetQuerySchema }),
  adminLandingStoryController.targets,
);
storyRouter.post("/", validate({ body: AdminLandingStoryBodySchema }), adminLandingStoryController.create);
storyRouter.patch(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema, body: AdminLandingStoryUpdateSchema }),
  adminLandingStoryController.update,
);
storyRouter.delete(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema }),
  adminLandingStoryController.remove,
);

router.use("/landing-stories", storyRouter);

const popupRouter = Router();

popupRouter.get("/", adminLandingPopupController.list);
popupRouter.post(
  "/",
  adminLandingPopupImageUpload,
  validate({ body: AdminLandingPopupBodySchema }),
  adminLandingPopupController.create,
);
popupRouter.patch(
  "/:itemId",
  adminLandingPopupImageUpload,
  validate({ params: AdminLandingBannerItemIdParamSchema, body: AdminLandingPopupBodySchema }),
  adminLandingPopupController.update,
);
popupRouter.delete(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema }),
  adminLandingPopupController.remove,
);

router.use("/landing-popups", popupRouter);

const promoBannerRouter = Router();

promoBannerRouter.get("/", adminLandingPromoBannerController.list);
promoBannerRouter.post(
  "/",
  adminLandingPromoBannerImageUpload,
  validate({ body: AdminLandingPromoBannerBodySchema }),
  adminLandingPromoBannerController.create,
);
promoBannerRouter.patch(
  "/:itemId",
  adminLandingPromoBannerImageUpload,
  validate({ params: AdminLandingBannerItemIdParamSchema, body: AdminLandingPromoBannerBodySchema }),
  adminLandingPromoBannerController.update,
);
promoBannerRouter.delete(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema }),
  adminLandingPromoBannerController.remove,
);

router.use("/landing-promo-banners", promoBannerRouter);

const mapPromoRouter = Router();

mapPromoRouter.get("/", adminLandingMapPromoController.get);
mapPromoRouter.patch(
  "/",
  adminLandingMapPromoImageUpload,
  validate({ body: AdminLandingMapPromoBodySchema }),
  adminLandingMapPromoController.update,
);

router.use("/landing-map-promo", mapPromoRouter);

const aboutRouter = Router();

aboutRouter.get("/", adminLandingAboutController.get);
aboutRouter.patch(
  "/",
  adminLandingAboutImageUpload,
  validate({ body: AdminLandingAboutBodySchema }),
  adminLandingAboutController.update,
);

router.use("/landing-about", aboutRouter);

const promotionFeesRouter = Router();

promotionFeesRouter.get("/", adminPromotionFeesController.get);
promotionFeesRouter.patch(
  "/",
  validate({ body: PromotionFeesSettingsPartialSchema }),
  adminPromotionFeesController.update,
);

router.use("/promotion-fees", promotionFeesRouter);

const searchSuggestionsRouter = Router();

searchSuggestionsRouter.get("/", adminSearchSuggestionController.list);
searchSuggestionsRouter.patch(
  "/settings",
  validate({ body: AdminSearchSuggestionSettingsBodySchema }),
  adminSearchSuggestionController.updateSettings,
);
searchSuggestionsRouter.post(
  "/block-term",
  validate({ body: AdminSearchSuggestionBlockTermBodySchema }),
  adminSearchSuggestionController.blockTrendingTerm,
);
searchSuggestionsRouter.post(
  "/purge-term",
  validate({ body: AdminSearchSuggestionBlockTermBodySchema }),
  adminSearchSuggestionController.purgeTrendingTerm,
);
searchSuggestionsRouter.post(
  "/",
  validate({ body: AdminSearchSuggestionBodySchema }),
  adminSearchSuggestionController.create,
);
searchSuggestionsRouter.patch(
  "/:itemId",
  validate({ params: AdminSearchSuggestionItemIdParamSchema, body: AdminSearchSuggestionUpdateBodySchema }),
  adminSearchSuggestionController.update,
);
searchSuggestionsRouter.delete(
  "/:itemId",
  validate({ params: AdminSearchSuggestionItemIdParamSchema }),
  adminSearchSuggestionController.remove,
);

router.use("/search-suggestions", searchSuggestionsRouter);

router.post("/media", adminMediaImageUpload, adminMediaController.upload);

router.get("/", adminPlatformSettingsController.list);
router.get("/:key", validate({ params: AdminPlatformSettingKeyParamSchema }), adminPlatformSettingsController.findOne);
router.patch(
  "/:key",
  validate({ params: AdminPlatformSettingKeyParamSchema }),
  validateAdminPlatformSettingUpdate,
  adminPlatformSettingsController.update,
);

export { router as adminPlatformSettingsRoutes };
